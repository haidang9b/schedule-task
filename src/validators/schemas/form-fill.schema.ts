export const formFillSchema = {
  type: 'object',
  required: ['template', 'data'],
  properties: {
    template: { type: 'string', minLength: 1 },
    data: { type: 'object' },
    outputPath: { type: 'string' },
  },
  additionalProperties: false,
};
