import type { AppConfig } from './config.js';

export interface LogStream {
  write(line: string): void;
}

/** The HelloAsso notification address holds its secret in the path. */
const SECRET_PATHS = /^(\/api\/helloasso\/notifications\/)[^/]+/;

/** URL without its query nor secret: queries carry sign-in tokens and searched names. */
function pathOf(url: string): string {
  return (url.split('?', 1)[0] ?? '').replace(SECRET_PATHS, '$1:secret');
}

/**
 * An error as the logs keep it: its name, its code and where it was thrown. Never its message nor
 * its details, which may quote the values of a query, addresses included.
 */
function errorOf(error: Error) {
  const { code } = error as { code?: unknown };
  return {
    type: error.name,
    message: 'withheld',
    ...((typeof code === 'string' || typeof code === 'number') && { code }),
    // The first line of a stack repeats the message.
    stack: (error.stack ?? '').split('\n').filter((line) => line.trimStart().startsWith('at ')).join('\n'),
  };
}

/** Request logs say what happened, never who: no address, no query, no header. */
export function loggerOptions(config: AppConfig, stream?: LogStream) {
  return {
    level: config.NODE_ENV === 'test' && !stream ? 'silent' : config.LOG_LEVEL,
    ...(stream && { stream }),
    serializers: {
      req: (request: { method: string; url: string }) => ({
        method: request.method,
        path: pathOf(request.url),
      }),
      err: errorOf,
    },
    // In case headers are ever logged on their own.
    redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
  };
}
