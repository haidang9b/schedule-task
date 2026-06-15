export const fileImportSchema = {
  type: 'object',
  required: ['filePaths', 'format'],
  properties: {
    filePaths: {
      type: 'array',
      items: { type: 'string', minLength: 1 },
      minItems: 1,
    },
    format: { type: 'string', enum: ['csv', 'xlsx'] },
    targetCollection: { type: 'string' },
  },
  additionalProperties: false,
};
