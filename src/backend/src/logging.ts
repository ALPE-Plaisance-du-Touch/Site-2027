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
    },
    // In case headers are ever logged on their own.
    redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
  };
}
