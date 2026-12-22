require('reflect-metadata');
const assert = require('assert');
const fs = require('fs').promises;
const os = require('os');
const path = require('path');
const { FileMemoryStore } = require('../../dist/ai/store/reference/file-memory.store');
const { CheckpointService } = require('../../dist/ai/memory/checkpoint.service');
const { ThreadService } = require('../../dist/ai/memory/thread.service');
const { resolveMemoryMaxTurns, resolveMemoryPath } = require('../../dist/ai/memory/internal/load-memory-config');
const { OrchestratorService } = require('../../dist/ai/runtime/orchestrator.service');
const { AiController } = require('../../dist/ai/ai.controller');

describe('thread checkpoints', function () {
  let dir;
  beforeEach(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), 'kivora-memory-')); });
  afterEach(async () => { await fs.rm(dir, { recursive: true, force: true }); });
  const config = { get: key => key === 'ai.store.memory.maxTurns' ? 2 : undefined };
  const threads = dir => new ThreadService(new CheckpointService(new FileMemoryStore(dir)), config);
  it('restores a sliding window after reconstructing the store', async () => {
    const first = threads(dir), id = first.ensureThread();
    assert.match(id, /^[0-9a-f-]{36}$/);
    for (let i = 1; i <= 3; i++) await first.appendTurn(id, `question${i}`, `answer${i}`);
    const second = threads(dir);
    assert.strictEqual(second.ensureThread(id), id);
    assert.deepStrictEqual((await second.buildContextMessages(id)).map(m => m.content), ['question2', 'answer2', 'question3', 'answer3']);
    assert.ok((await new FileMemoryStore(dir).load(id)).updatedAt);
    await assert.rejects(new FileMemoryStore(dir).load('../bad'), /Invalid threadId/);
  });
  it('validates configuration', () => {
    assert.strictEqual(resolveMemoryMaxTurns({ get: () => undefined }), 20);
    assert.throws(() => resolveMemoryMaxTurns({ get: () => 0 }), /positive integer/);
    assert.throws(() => resolveMemoryPath({ get: () => undefined }), /non-empty path/);
  });
  it('passes recovered messages to the model and saves successful turns only', async () => {
    const thread = threads(dir), id = thread.ensureThread();
    const seen = [];
    const agent = { name: 'a', skills: [], tools: [], prompt: '' };
    const trace = { createRun: async () => {}, addStep: async () => {}, complete: async () => {}, fail: async () => {} };
    const planner = { plan: async messages => { seen.push([...messages]); return { action: { type: 'final', output: 'answer' } }; } };
    const run = new OrchestratorService({ get: () => agent }, {}, {}, planner, {}, trace, thread);
    const result = await run.run('a', 'first', {}, undefined, id);
    assert.deepStrictEqual(Object.keys(result), ['runId', 'output', 'steps']);
    await run.run('a', 'follow up', {}, undefined, id);
    assert.deepStrictEqual(seen[1].slice(1).map(m => m.content), ['first', 'answer', 'follow up']);
    planner.plan = async () => { throw new Error('failure'); };
    await assert.rejects(run.run('a', 'failed', {}, undefined, id), /failure/);
    assert.deepStrictEqual((await thread.buildContextMessages(id)).map(m => m.content), ['first', 'answer', 'follow up', 'answer']);
  });
  it('passes the same thread ID through both endpoints and preserves result shape', async () => {
    const calls = [], result = { runId: 'r', output: 'ok', steps: [] };
    const handle = async (...args) => { calls.push(args); return result; };
    const orchestrator = { run: handle, runStream: handle };
    const controller = new AiController({}, {}, {}, {}, {}, {}, orchestrator, threads(dir));
    const { EventEmitter } = require('events');
    const request = Object.assign(new EventEmitter(), { aiIdentity: {} });
    const headers = {}, response = Object.assign(new EventEmitter(), { setHeader: (key, value) => { headers[key] = value; }, set: () => {}, end: value => { response.body = value; } });
    assert.deepStrictEqual(await controller.runAgent({ agent: 'a', input: 'x' }, { aiIdentity: {} }, response), result);
    const id = headers['X-Thread-Id'];
    await controller.streamAgent({ agent: 'a', input: 'y', threadId: id }, request, response);
    assert.strictEqual(calls[0][4], id);
    assert.strictEqual(calls[1][4], id);
    assert.strictEqual(response.body, `event: done\ndata: ${JSON.stringify(result)}\n\n`);
    await assert.rejects(controller.runAgent({ agent: 'a', input: 'x', threadId: '../x' }, {}, response), error => error.getStatus() === 400);
  });
});
