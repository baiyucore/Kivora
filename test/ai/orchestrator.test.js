const assert = require('assert');
const fs = require('fs').promises;
const os = require('os');
const path = require('path');
const { PlannerService } = require('../../dist/ai/runtime/planner.service');
const { ExecutorService } = require('../../dist/ai/runtime/executor.service');
const { OrchestratorService } = require('../../dist/ai/runtime/orchestrator.service');
const { TraceService } = require('../../dist/ai/trace/trace.service');
const { FileTraceStore } = require('../../dist/ai/store/reference/file-trace.store');
const { resolveTraceStorePath } = require('../../dist/ai/store/internal/load-store-config');
const { OpenAiCompatibleProvider } = require('../../dist/ai/llm/providers/openai-compatible');

describe('agent orchestration', function () {
  let dir, store, trace;
  beforeEach(async function () { dir = await fs.mkdtemp(path.join(os.tmpdir(), 'kivora-trace-')); store = new FileTraceStore(dir); trace = new TraceService(store); });
  afterEach(async function () { await fs.rm(dir, { recursive: true, force: true }); });
  function setup(replies) {
    const seen = [];
    const gateway = { chat: async (messages, options) => { seen.push({ messages: JSON.parse(JSON.stringify(messages)), options }); return replies.shift(); } };
    const skill = { name: 'lookup', description: 'lookup', inputSchema: { type: 'object' }, execute: async (input, context) => ({ input, identity: context.identity }) };
    const tool = { name: 'other', description: 'other', inputSchema: { type: 'object' }, source: 'mcp', execute: async () => 'ok' };
    const skills = { get: name => name === skill.name ? skill : undefined };
    const tools = { get: name => name === tool.name ? tool : undefined };
    const agents = { get: name => name === 'agent' ? { name, skills: ['lookup'], tools: ['other'], prompt: 'hello', model: 'model' } : undefined };
    return { seen, run: new OrchestratorService(agents, skills, tools, new PlannerService(gateway), new ExecutorService(skills, tools), trace) };
  }
  it('stores the agent name when a run is created', async function () {
    await trace.createRun('test-run', 'test-agent');
    assert.strictEqual((await trace.get('test-run')).agentName, 'test-agent');
  });
  it('executes native calls and persists the completed result', async function () {
    const calls = [{ id: 'c1', type: 'function', function: { name: 'lookup', arguments: '{"id":1}' } }, { id: 'c2', type: 'function', function: { name: 'other', arguments: '{}' } }];
    const { run, seen } = setup([{ role: 'assistant', content: '', tool_calls: calls }, { role: 'assistant', content: 'finished' }]);
    const streamed = [];
    const result = await run.run('agent', 'question', { identity: { id: 'u' } }, step => streamed.push(step));
    assert.strictEqual(result.output, 'finished');
    assert.deepStrictEqual(result.steps.map(x => [x.round, x.type, x.name]), [[1, 'skill', 'lookup'], [1, 'tool', 'other'], [2, 'final', undefined]]);
    assert.strictEqual(result.steps[1].source, 'mcp');
    assert.deepStrictEqual(streamed, result.steps);
    assert.deepStrictEqual(seen[1].messages.slice(-3).map(x => x.role), ['assistant', 'tool', 'tool']);
    assert.deepStrictEqual(seen[0].options.tools.map(x => x.function.name), ['lookup', 'other']);
    const saved = await store.load(result.runId);
    assert.strictEqual(saved.agentName, 'agent');
    assert.strictEqual(saved.status, 'completed');
    assert.deepStrictEqual(saved.result, result);
    assert.deepStrictEqual(saved.steps, result.steps);
    assert.deepStrictEqual(result.steps.at(-1), { type: 'final', round: 2, output: 'finished' });
    assert.deepStrictEqual(saved.events.at(-2), { type: 'step', data: result.steps.at(-1) });
    assert.strictEqual(saved.events.at(-1).type, 'done');
  });
  it('records a final step when the model answers immediately', async function () {
    const { run } = setup([{ role: 'assistant', content: 'answer' }]);
    const result = await run.run('agent', 'test');
    assert.deepStrictEqual(result.steps, [{ type: 'final', round: 1, output: 'answer' }]);
    assert.deepStrictEqual((await store.load(result.runId)).steps, result.steps);
  });
  it('uses JSON fallback and sends unknown calls back to the model', async function () {
    const { run, seen } = setup([{ role: 'assistant', content: '{"action":"call","name":"missing","input":{}}' }, { role: 'assistant', content: '{"action":"final","output":"handled"}' }]);
    const result = await run.run('agent', 'test');
    assert.strictEqual(result.output, 'handled');
    assert.strictEqual(result.steps[0].type, 'observe');
    assert.strictEqual(result.steps[0].name, 'missing');
    assert.match(result.steps[0].output.error, /Unknown or unavailable/);
    assert.strictEqual(seen[1].messages.at(-2).content, '{"action":"call","name":"missing","input":{}}');
    assert.strictEqual(seen[1].messages.at(-1).tool_call_id, seen[1].messages.at(-2).tool_calls[0].id);
  });
  it('observes malformed tool arguments and stops after five rounds', async function () {
    const response = { role: 'assistant', content: '', tool_calls: [{ id: 'bad', type: 'function', function: { name: 'lookup', arguments: '{' } }] };
    const { run, seen } = setup(Array.from({ length: 5 }, () => response));
    await assert.rejects(run.run('agent', 'test'), /maximum of 5 rounds/);
    assert.strictEqual(seen.length, 5);
    assert.match(seen[1].messages.at(-1).content, /Invalid JSON/);
    const files = await fs.readdir(dir);
    const saved = JSON.parse(await fs.readFile(path.join(dir, files[0]), 'utf8'));
    assert.strictEqual(saved.agentName, 'agent');
    assert.strictEqual(saved.status, 'failed');
    assert.strictEqual(saved.steps.length, 5);
  });
  it('resolves configured and default trace paths', function () {
    assert.strictEqual(resolveTraceStorePath({ get: () => './data/trace' }), path.resolve('./data/trace'));
    assert.strictEqual(resolveTraceStorePath({ get: () => undefined }), path.resolve('.kivora/trace'));
    assert.throws(() => resolveTraceStorePath({ get: () => ({}) }), /non-empty path/);
  });
  it('preserves native tool calls from the OpenAI-compatible provider', async function () {
    const previous = global.fetch;
    const tool_calls = [{ id: 'c', type: 'function', function: { name: 'lookup', arguments: '{}' } }];
    global.fetch = async () => ({ ok: true, json: async () => ({ choices: [{ message: { role: 'assistant', content: null, tool_calls } }] }) });
    try { assert.deepStrictEqual((await new OpenAiCompatibleProvider({ baseURL: 'http://example', model: 'm' }).chat([], {})).tool_calls, tool_calls); }
    finally { global.fetch = previous; }
  });
});
