export const fileReadSchema = {
  type: 'object',
  required: ['filePath'],
  properties: {
    filePath: { type: 'string', minLength: 1 },
    encoding: { type: 'string', enum: ['utf8', 'latin1', 'ascii'] },
  },
  additionalProperties: false,
};
