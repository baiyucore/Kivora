const assert = require('assert');
const { EventEmitter } = require('events');
const { LangChainPlannerService } = require('../../dist/ai/lc-lg-runtime/langchain/langchian-planner.service');
const { OpenAiCompatibleProvider } = require('../../dist/ai/llm/providers/openai-compatible');
const { AiController } = require('../../dist/ai/ai.controller');

describe('agent streaming', () => {
  it('emits text before the model stream completes', async () => {
    let release;
    const wait = new Promise(resolve => { release = resolve; });
    const gateway = { streamMessage: async function* () { yield { type: 'text', text: 'Hello' }; await wait; yield { type: 'text', text: ' world' }; } };
    const planner = new LangChainPlannerService(gateway);
    const chunks = [];
    const running = planner.planStream([], [], undefined, text => chunks.push(text));
    await new Promise(resolve => setImmediate(resolve));
    assert.deepStrictEqual(chunks, ['Hello']);
    release();
    const plan = await running;
    assert.deepStrictEqual(chunks, ['Hello', ' world']);
    assert.deepStrictEqual(plan.action, { type: 'final', output: 'Hello world' });
  });
  it('reassembles fragmented tool calls and keeps JSON action out of text deltas', async () => {
    const gateway = { streamMessage: async function* () {
      yield { type: 'tool_call', index: 0, id: 'c1', name: 'look', arguments: '{"q":' };
      yield { type: 'tool_call', index: 0, name: 'up', arguments: '"x"}' };
    } };
    const planner = new LangChainPlannerService(gateway), chunks = [];
    const plan = await planner.planStream([], [], undefined, text => chunks.push(text));
    assert.deepStrictEqual(chunks, []);
    assert.deepStrictEqual(plan.action, { type: 'call', name: 'lookup', input: { q: 'x' } });
    assert.strictEqual(plan.toolCallId, 'c1');
    gateway.streamMessage = async function* () { yield { type: 'text', text: '{"action":"call",' }; yield { type: 'text', text: '"name":"lookup","input":{}}' }; };
    assert.strictEqual((await planner.planStream([], [], undefined, text => chunks.push(text))).action.type, 'call');
    assert.deepStrictEqual(chunks, []);
  });
  it('parses OpenAI text and tool deltas without changing text-only streaming', async () => {
    const originalFetch = global.fetch;
    const body = [
      'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"c1","function":{"name":"lookup","arguments":"{\\"q\\":"}}]}}]}\n\n',
      'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"\\"x\\"}"}}]}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"ok"}}]}\n\n', 'data: [DONE]\n\n',
    ].join('');
    global.fetch = async () => new Response(new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode(body)); controller.close(); } }), { status: 200 });
    try {
      const provider = new OpenAiCompatibleProvider({ baseURL: 'https://example.invalid', model: 'test' });
      const chunks = [];
      for await (const chunk of provider.streamMessage([], {})) chunks.push(chunk);
      assert.strictEqual(chunks[0].id, 'c1');
      assert.strictEqual(chunks[0].arguments + chunks[1].arguments, '{"q":"x"}');
      assert.deepStrictEqual(chunks[2], { type: 'text', text: 'ok' });
      const texts = [];
      for await (const text of provider.stream([], {})) texts.push(text);
      assert.deepStrictEqual(texts, ['ok']);
    } finally { global.fetch = originalFetch; }
  });
  it('writes delta and step events then the unchanged result, and propagates disconnect', async () => {
    const result = { runId: 'r', output: 'ok', steps: [] };
    let abort;
    const orchestrator = { async runStream(agent, input, context, onStep, thread, onDelta, signal) {
      abort = signal; onDelta('o'); onStep({ type: 'plan', round: 1 }); onDelta('k'); return result;
    } };
    const controller = new AiController({}, {}, {}, {}, {}, {}, orchestrator, { ensureThread: () => 'thread' });
    const request = Object.assign(new EventEmitter(), { aiIdentity: {} });
    const writes = [];
    const response = Object.assign(new EventEmitter(), { setHeader() {}, set() {}, write(value) { writes.push(value); this.headersSent = true; }, end(value) { writes.push(value); } });
    await controller.streamAgent({ agent: 'a', input: 'q' }, request, response);
    assert.deepStrictEqual(writes.map(value => value.match(/^event: (\w+)/)[1]), ['delta', 'step', 'delta', 'done']);
    assert.strictEqual(writes[3], `event: done\ndata: ${JSON.stringify(result)}\n\n`);
    assert.strictEqual(abort.aborted, false);
    assert.strictEqual(request.listenerCount('aborted'), 0);
    orchestrator.runStream = async (...args) => { request.emit('aborted'); assert.strictEqual(args[6].aborted, true); throw new Error('aborted'); };
    response.headersSent = false;
    await assert.rejects(controller.streamAgent({ agent: 'a', input: 'q' }, request, response), /aborted/);
  });
});
