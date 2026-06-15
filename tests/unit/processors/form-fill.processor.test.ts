import { describe, it, expect } from 'vitest';
import { FormFillProcessor } from '../../../src/queue/processors/form-fill.processor';

function makeJob(payload: unknown) {
  return { data: { taskId: 't1', type: 'FORM_FILL', payload, correlationId: 'c1', timeoutMs: 5000, attempt: 1 } };
}

describe('FormFillProcessor', () => {
  const processor = new FormFillProcessor();

  it('renders Handlebars template', async () => {
    const result = await processor.execute(makeJob({
      template: 'Hello {{name}}, you are {{age}} years old.',
      data: { name: 'Alice', age: 30 },
    }) as never);

    expect(result.success).toBe(true);
    const data = result.data as { rendered: string; length: number };
    expect(data.rendered).toContain('Hello Alice');
    expect(data.rendered).toContain('30');
    expect(data.length).toBeGreaterThan(0);
  });

  it('includes outputPath in result when provided', async () => {
    const result = await processor.execute(makeJob({
      template: 'Report: {{title}}',
      data: { title: 'Q1' },
      outputPath: '/tmp/vitest-form-fill-test.txt',
    }) as never);

    // The processor writes the file — just verify result shape
    expect(result.success).toBe(true);
    const data = result.data as { outputPath: string };
    expect(data.outputPath).toBe('/tmp/vitest-form-fill-test.txt');
  });
});
