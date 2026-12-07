/** Body of every error answer. */
export const errorResponseSchema = {
  type: 'object',
  required: ['error', 'message'],
  additionalProperties: false,
  properties: { error: { type: 'string' }, message: { type: 'string' } },
} as const;
