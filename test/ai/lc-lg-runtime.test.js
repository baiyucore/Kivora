const assert = require('assert');
const { LangGraphOrchestratorService } = require('../../dist/ai/lc-lg-runtime/langgraph/langgraph-orchestrator.service');
const { LangChainPlannerService } = require('../../dist/ai/lc-lg-runtime/langchain/langchian-planner.service');
const { ExecutorService } = require('../../dist/ai/runtime/executor.service');
const { adaptSkillTool } = require('../../dist/ai/lc-lg-runtime/langchain/skill-tool.adapter');
const { resolveMaxIterations } = require('../../dist/ai/lc-lg-runtime/internal/load-runtime-config');

describe('LangChain / LangGraph runtime', () => {
  const definition = { name: 'lookup', description: 'lookup', inputSchema: { type: 'object', properties: { q: { type: 'string' } }, required: ['q'] }, source: 'mcp', execute: async input => ({ found: input.q }) };
  function setup(repeat = false, max, blocked = false) {
    const seen = { requests: [], steps: [], turns: [], completed: [], failed: [] };
    const gateway = { streamMessage: () => undefined, async chat(messages, options) {
      seen.requests.push({ messages, options });
      if (repeat || seen.requests.length === 1) return { role: 'assistant', content: '', tool_calls: [{ id: 'call-1', type: 'function', function: { name: 'lookup', arguments: '{"q":"hello"}' } }] };
      return { role: 'assistant', content: 'done' };
    } };
    const skills = { get: () => undefined };
    const tools = { get: name => name === 'lookup' ? definition : undefined };
    const trace = { async createRun() {}, async addStep(id, step) { seen.steps.push(step); }, async complete(result) { seen.completed.push(result); }, async fail(id, error) { seen.failed.push(error); } };
    const thread = { ensureThread: id => id || 'new', async buildContextMessages(id) { seen.thread = id; return [{ role: 'user', content: 'previous' }]; }, async appendTurn(...turn) { seen.turns.push(turn); } };
    const guard = { check: () => blocked ? { safe: false, reason: 'blocked' } : { safe: true } };
    const config = { get: () => max };
    const runtime = new LangGraphOrchestratorService({ get: () => ({ name: 'agent', skills: [], tools: ['lookup'] }) }, skills, tools, new LangChainPlannerService(gateway), new ExecutorService(skills, tools), trace, config, thread, guard);
    return { runtime, seen, gateway };
  }
  it('adapts executable skill and tool definitions', async () => {
    const context = { identity: { id: 'u' } };
    const skill = adaptSkillTool({ ...definition, execute: async (input, ctx) => ({ input, same: ctx === context }) }, context);
    assert.deepStrictEqual(JSON.parse(await skill.invoke({ q: 'x' })), { input: { q: 'x' }, same: true });
    assert.deepStrictEqual(JSON.parse(await adaptSkillTool(definition, {}).invoke({ q: 'x' })), { found: 'x' });
  });
  it('runs graph with tool output, trace, callbacks, and thread', async () => {
    const { runtime, seen } = setup();
    const emitted = [];
    const result = await runtime.runStream('agent', 'question', {}, step => emitted.push(step), 'thread1');
    assert.strictEqual(result.output, 'done');
    assert.deepStrictEqual(Object.keys(result), ['runId', 'output', 'steps']);
    assert.deepStrictEqual(emitted, result.steps);
    assert.deepStrictEqual(seen.steps, result.steps);
    assert.strictEqual(seen.thread, 'thread1');
    assert.deepStrictEqual(seen.turns, [['thread1', 'question', 'done']]);
    assert.strictEqual(seen.requests[0].options.tools[0].function.name, 'lookup');
    assert.strictEqual(seen.requests[1].messages.at(-1).content, '{"found":"hello"}');
    assert(result.steps.some(step => step.node === 'plan' && step.planner === 'langchain'));
    assert(result.steps.some(step => step.node === 'execute' && step.source === 'mcp'));
    assert(result.steps.some(step => step.node === 'observe'));
    assert.strictEqual(seen.completed.length, 1);
  });
  it('streams a tool round followed by incremental final text through the graph', async () => {
    const { runtime, seen, gateway } = setup();
    let release;
    const wait = new Promise(resolve => { release = resolve; });
    let round = 0;
    gateway.streamMessage = async function* (messages, options) {
      round++;
      seen.requests.push({ messages, options });
      if (round === 1) {
        yield { type: 'tool_call', index: 0, id: 'c1', name: 'lookup', arguments: '{"q":"hello"}' };
      } else {
        yield { type: 'text', text: 'do' };
        await wait;
        yield { type: 'text', text: 'ne' };
      }
    };
    const deltas = [];
    const running = runtime.runStream('agent', 'q', {}, undefined, 't', text => deltas.push(text));
    while (!deltas.length) await new Promise(resolve => setImmediate(resolve));
    assert.deepStrictEqual(deltas, ['do']);
    release();
    const result = await running;
    assert.deepStrictEqual(deltas, ['do', 'ne']);
    assert.strictEqual(result.output, 'done');
    assert.strictEqual(seen.requests[1].messages.at(-1).content, '{"found":"hello"}');
    assert(result.steps.some(step => step.node === 'execute' && step.source === 'mcp'));
    assert.deepStrictEqual(seen.turns, [['t', 'q', 'done']]);
  });
  it('limits iterations and records failure', async () => {
    const { runtime, seen } = setup(true, 2);
    await assert.rejects(runtime.run('agent', 'q'), /maximum of 2 rounds/);
    assert.strictEqual(seen.requests.length, 2);
    assert.strictEqual(seen.failed.length, 1);
  });
  it('runs guardrail before planning', async () => {
    const { runtime, seen } = setup(false, undefined, true);
    const result = await runtime.run('agent', 'q');
    assert.strictEqual(result.steps[0].type, 'guardrail');
    assert.strictEqual(seen.requests.length, 0);
  });
  it('defaults and validates the iteration limit', () => {
    assert.strictEqual(resolveMaxIterations({ get: () => undefined }), 5);
    assert.throws(() => resolveMaxIterations({ get: () => 0 }), /positive integer/);
  });
});
