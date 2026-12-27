import multipart from '@fastify/multipart';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { MAX_FILE_BYTES, cleanFileName } from '../content/media.js';
import { ApiError } from '../errors.js';

/** The file, with the boundaries and headers of the form around it. */
export const UPLOAD_BODY_LIMIT = MAX_FILE_BYTES + 64 * 1024;

/** Lets the routes of this plugin, and no other, read a form that carries one file. */
export async function acceptUploads(app: FastifyInstance): Promise<void> {
  await app.register(multipart, {
    limits: { fileSize: MAX_FILE_BYTES, files: 1, fields: 0, parts: 1 },
  });
}

/** The single file of a form, not checked yet. */
export async function readUpload(
  app: FastifyInstance,
  request: FastifyRequest,
): Promise<{ fileName: string; data: Buffer }> {
  if (!request.isMultipart()) {
    throw new ApiError(400, 'not_multipart', 'Send the file in a multipart form');
  }
  try {
    const part = await request.file();
    if (!part) throw new ApiError(400, 'no_file', 'The form holds no file');
    return { fileName: cleanFileName(part.filename), data: await part.toBuffer() };
  } catch (error) {
    if (error instanceof app.multipartErrors.RequestFileTooLargeError) {
      throw new ApiError(413, 'file_too_large', 'A file may weigh 10 MB at most');
    }
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, 'invalid_form', 'The form could not be read');
  }
}
