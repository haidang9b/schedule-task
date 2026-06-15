export const emailSchema = {
  type: 'object',
  required: ['to', 'subject', 'body'],
  properties: {
    to: {
      type: 'array',
      items: { type: 'string', format: 'email' },
      minItems: 1,
    },
    cc: {
      type: 'array',
      items: { type: 'string', format: 'email' },
    },
    subject: { type: 'string', minLength: 1 },
    body: { type: 'string', minLength: 1 },
    bodyType: { type: 'string', enum: ['text', 'html'] },
    attachments: {
      type: 'array',
      items: {
        type: 'object',
        required: ['filename', 'path'],
        properties: {
          filename: { type: 'string' },
          path: { type: 'string' },
        },
      },
    },
  },
  additionalProperties: false,
};
