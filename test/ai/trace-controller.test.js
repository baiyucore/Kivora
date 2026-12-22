require('reflect-metadata');
const assert = require('assert');
const { PATH_METADATA, METHOD_METADATA, GUARDS_METADATA } = require('@nestjs/common/constants');
const { AiAuthGuard } = require('../../dist/ai/auth/ai-auth.guard');
const { TraceController } = require('../../dist/ai/trace/trace.controller');

describe('trace replay endpoint', () => {
  it('registers the GET route under the AI authentication guard', () => {
    assert.strictEqual(Reflect.getMetadata(PATH_METADATA, TraceController), 'api/ai/trace');
    assert.strictEqual(Reflect.getMetadata(PATH_METADATA, TraceController.prototype.get), ':runId');
    assert.strictEqual(Reflect.getMetadata(METHOD_METADATA, TraceController.prototype.get), 0);
    assert.ok(Reflect.getMetadata(GUARDS_METADATA, TraceController).includes(AiAuthGuard));
  });

  it('returns the requested record and reports missing or invalid ids', async () => {
    const record = { runId: 'run-1', steps: [{ type: 'tool', source: 'mcp' }] };
    const controller = new TraceController({ get: async id => id === record.runId ? record : undefined });
    assert.deepStrictEqual(await controller.get('run-1'), record);
    await assert.rejects(controller.get('missing'), error => error.getStatus() === 404);
    await assert.rejects(controller.get('../run-1'), error => error.getStatus() === 400);
  });
});
