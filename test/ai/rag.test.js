const assert = require('assert');
const fs = require('fs').promises;
const os = require('os');
const path = require('path');
const { chunk } = require('../../dist/ai/rag/chunker');
const { RetrieverService } = require('../../dist/ai/rag/retriever.service');
const { EmbeddingGateway } = require('../../dist/ai/embedding/embedding.gateway');
const { OpenAiCompatibleEmbeddingProvider } = require('../../dist/ai/embedding/providers/openai-compatible');
const { FileVectorStore } = require('../../dist/ai/store/reference/file-vector.store');
const { ToolRegistryService } = require('../../dist/ai/tool/tool-registry.service');
const { OrchestratorService } = require('../../dist/ai/runtime/orchestrator.service');
const { PlannerService } = require('../../dist/ai/runtime/planner.service');
const { ExecutorService } = require('../../dist/ai/runtime/executor.service');

describe('RAG', function () {
  it('chunks with overlap and rejects invalid configuration', function () {
    assert.deepStrictEqual(chunk('abcdefgh', { size: 4, overlap: 1 }), ['abcd', 'defg', 'gh']);
    assert.throws(() => chunk('x', { size: 2, overlap: 2 }), /Invalid/);
  });
  it('batches, retries transient failures and restores response order', async function () {
    const previous = global.fetch; let calls = 0;
    global.fetch = async (_url, req) => {
      calls++;
      if (calls === 1) return { ok: false, status: 429 };
      const input = JSON.parse(req.body).input;
      return { ok: true, json: async () => ({ data: input.map((_, index) => ({ index, embedding: [index + 1] })).reverse() }) };
    };
    try {
      const provider = new OpenAiCompatibleEmbeddingProvider({ baseURL: 'http://example', model: 'm', batchSize: 2, retries: 1 });
      assert.deepStrictEqual(await provider.embed(['a', 'b', 'c']), [[1], [2], [1]]);
      assert.strictEqual(calls, 3);
    } finally { global.fetch = previous; }
  });
  it('ingests, replaces old chunks on re-ingest and retrieves sources', async function () {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'kivora-rag-'));
    try {
      const fixtures = path.join(dir, 'docs'); await fs.mkdir(fixtures);
      await fs.writeFile(path.join(fixtures, 'a.md'), 'abcdefgh');
      let size = 3;
      const provider = { embed: async texts => texts.map(text => [text.length, 1]) };
      const config = { get: key => key === 'ai.rag' ? { chunk: { size }, topK: 10 } : key === 'ai.embedding' ? { default: 'test', models: { test: { use: provider } } } : undefined };
      const store = new FileVectorStore(path.join(dir, 'vectors'));
      const retriever = new RetrieverService(config, new EmbeddingGateway(config), store);
      assert.deepStrictEqual(await retriever.ingestFromDirectory(fixtures), { ingested: 1, chunks: 3 });
      size = 5;
      assert.deepStrictEqual(await retriever.ingestFromDirectory(fixtures), { ingested: 1, chunks: 2 });
      const found = await retriever.retrieve('abcde');
      assert.strictEqual(found.length, 2);
      assert.strictEqual(found[0].content, 'abcde');
      assert.strictEqual(found[0].metadata.source, 'a.md');
      assert.ok(found[0].source.endsWith('a.md'));
    } finally { await fs.rm(dir, { recursive: true, force: true }); }
  });
  it('records retrieve output in the tool step and model context', async function () {
    const passages = [{ content: 'evidence', source: 'a.md', score: 1 }];
    const registry = new ToolRegistryService({}, { retrieve: async () => passages }); registry.onModuleInit();
    const skills = { get: () => undefined };
    const agents = { get: () => ({ name: 'test', skills: [], tools: ['retrieve'], prompt: '' }) };
    let calls = 0, observed;
    const gateway = { chat: async messages => { if (calls++) { observed = messages.at(-1).content; return { role: 'assistant', content: 'answer' }; } return { role: 'assistant', content: '', tool_calls: [{ id: 'c', type: 'function', function: { name: 'retrieve', arguments: '{"query":"question"}' } }] }; } };
    const trace = { createRun: async () => {}, addStep: async () => {}, complete: async () => {}, fail: async () => {} };
    const run = new OrchestratorService(agents, skills, registry, new PlannerService(gateway), new ExecutorService(skills, registry), trace);
    const result = await run.run('test', 'question');
    assert.deepStrictEqual(result.steps[0].output, passages);
    assert.strictEqual(result.steps[0].source, 'builtin');
    assert.deepStrictEqual(JSON.parse(observed), passages);
  });
});
