import type { FastifyRequest } from 'fastify';

export interface LoggerSettings {
  level?: string;
  stream?: { write: (line: string) => void };
}

const safeCode = (code: unknown) =>
  typeof code === 'string' && /^[A-Z0-9_]{1,64}$/.test(code) ? code : undefined;

const stackFrames = ({ stack = '', message }: Error) =>
  stack
    .slice(stack.indexOf(message) + message.length)
    .split('\n')
    .filter((line) => /^\s+at .*:\d+:\d+\)?$/.test(line))
    .join('\n');

const codeOf = (error: unknown) => safeCode((error as { code?: unknown } | undefined)?.code);

const serializeError = (error: Error) => ({
  type: error.constructor.name,
  message: '',
  code: codeOf(error) ?? codeOf(error.cause),
  stack: stackFrames(error),
});

const serializeRequest = (request: FastifyRequest) => ({
  method: request.method,
  route: request.routeOptions?.url ?? 'unmatched',
});

export const loggerOptions = (settings: LoggerSettings) => ({
  ...settings,
  serializers: { req: serializeRequest, err: serializeError },
});
