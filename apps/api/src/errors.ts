import { STATUS_CODES, type IncomingMessage, type ServerResponse } from 'node:http';
import type { Socket } from 'node:net';
import type { ErrorResponse } from '@wardrobe/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

export class AppError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const unauthorized = () => new AppError(401, 'unauthorized', 'Sign in to continue.');

export const notFound = () => new AppError(404, 'not_found', 'Not found.');

export const validationFailed = (fields: Record<string, string>) =>
  new AppError(400, 'validation_failed', 'The request is invalid.', fields);

export const rateLimited = (statusCode: number) =>
  new AppError(statusCode, 'rate_limited', 'Too many requests. Try again shortly.');

export const weatherUnavailable = (cause: unknown) =>
  Object.assign(
    new AppError(503, 'weather_unavailable', 'Weather is unavailable. Try again later.'),
    { cause },
  );

const badRequest = () => new AppError(400, 'bad_request', 'The request could not be read.');

const serverRejections: Record<number, AppError> = {
  400: badRequest(),
  413: new AppError(413, 'payload_too_large', 'The request is too large.'),
  415: new AppError(415, 'unsupported_media_type', 'Send the request as JSON.'),
};

const internalError = new AppError(500, 'internal_error', 'Something went wrong.');

const toAppError = (error: unknown) => {
  if (error instanceof AppError) return error;
  const { code, statusCode = 500 } = error as { code?: string; statusCode?: number };
  const fromFastify = code?.startsWith('FST_') && statusCode < 500;
  return fromFastify ? (serverRejections[statusCode] ?? badRequest()) : internalError;
};

const unreadableRequests: Record<string, AppError> = {
  ERR_HTTP_REQUEST_TIMEOUT: new AppError(408, 'request_timeout', 'The request took too long.'),
  HPE_HEADER_OVERFLOW: new AppError(431, 'headers_too_large', 'The request headers are too large.'),
};

const unmetExpectation = new AppError(417, 'expectation_failed', 'The request is not supported.');

const errorBody = ({ code, message, fields }: AppError): ErrorResponse => ({
  error: { code, message, ...(fields && { fields }) },
});

const rawHeaders = (body: string) => ({
  'content-type': 'application/json; charset=utf-8',
  'content-length': Buffer.byteLength(body),
  connection: 'close',
});

export const sendError = (reply: FastifyReply, error: AppError) =>
  reply.code(error.statusCode).send(errorBody(error));

export const handleError = (error: unknown, request: FastifyRequest, reply: FastifyReply) => {
  const appError = toAppError(error);
  if (appError.statusCode >= 500) request.log.error({ err: error }, 'request failed');
  else request.log.info({ code: appError.code }, 'request rejected');
  return sendError(reply, appError);
};

export const handleMalformedUrl = (
  _error: unknown,
  _request: FastifyRequest,
  reply: FastifyReply,
) => sendError(reply, badRequest());

export function handleClientError(
  this: FastifyInstance,
  error: NodeJS.ErrnoException,
  socket: Socket,
) {
  if (error.code === 'ECONNRESET' || socket.destroyed) return;
  const appError = unreadableRequests[error.code ?? ''] ?? badRequest();
  this.log.info({ code: appError.code }, 'request rejected');
  if (socket.writable) {
    const body = JSON.stringify(errorBody(appError));
    const headers = Object.entries(rawHeaders(body)).map(([name, value]) => `${name}: ${value}`);
    const statusLine = `HTTP/1.1 ${appError.statusCode} ${STATUS_CODES[appError.statusCode]}`;
    socket.write([statusLine, ...headers, '', body].join('\r\n'));
  }
  socket.destroy(error);
}

export const handleUnmetExpectation = (
  log: FastifyInstance['log'],
  response: ServerResponse<IncomingMessage>,
) => {
  log.info({ code: unmetExpectation.code }, 'request rejected');
  const body = JSON.stringify(errorBody(unmetExpectation));
  response.writeHead(unmetExpectation.statusCode, rawHeaders(body)).end(body);
};
