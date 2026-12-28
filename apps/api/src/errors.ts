import type { ErrorResponse } from '@wardrobe/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';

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

export const sendError = (reply: FastifyReply, { statusCode, code, message, fields }: AppError) => {
  const body: ErrorResponse = { error: { code, message, ...(fields && { fields }) } };
  return reply.code(statusCode).send(body);
};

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
