import type { AppConfig } from './config.js';

export interface LogStream {
  write(line: string): void;
}

/** URL without its query: queries carry sign-in tokens and searched names. */
function pathOf(url: string): string {
  return url.split('?', 1)[0] ?? '';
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
