const assert = require('assert');
const { EventEmitter } = require('events');
const { PassThrough, Writable } = require('stream');
const childProcess = require('child_process');
const { McpClient } = require('../../dist/ai/mcp/mcp.client');
const { loadMcpConfig } = require('../../dist/ai/mcp/internal/load-mcp-config');
const { McpRegistryService } = require('../../dist/ai/mcp/mcp-registry.service');

const descriptor = { name: 'lookup', description: 'Find', inputSchema: { type: 'object' } };

describe('MCP', () => {
  it('defaults missing configuration to disabled', () => {
    assert.deepStrictEqual(loadMcpConfig({ get: () => undefined }), { enabled: false, servers: [] });
  });

  it('reads enabled and servers from ai.mcp', () => {
    const servers = [{ name: 'local', command: 'example' }];
    for (const enabled of [true, false]) {
      assert.deepStrictEqual(loadMcpConfig({ get: key => {
        assert.strictEqual(key, 'ai.mcp');
        return { enabled, servers };
      } }), { enabled, servers });
    }
  });

  it('initializes HTTP, carries the session, parses SSE and calls tools', async () => {
    const original = global.fetch;
    const calls = [];
    global.fetch = async (url, options) => {
      const message = JSON.parse(options.body);
      calls.push({ message, headers: options.headers });
      if (message.method === 'initialize') return new Response(JSON.stringify({ jsonrpc: '2.0', id: message.id, result: { protocolVersion: '2025-03-26' } }), { headers: { 'Content-Type': 'application/json', 'Mcp-Session-Id': 'session-1' } });
      if (message.method === 'notifications/initialized') return new Response(null, { status: 202 });
      const result = message.method === 'tools/list' ? { tools: [descriptor] } : { content: [{ type: 'text', text: 'ok' }] };
      return new Response(`event: message\r\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: message.id, result })}\r\n\r\n`, { headers: { 'Content-Type': 'text/event-stream' } });
    };
    const client = new McpClient({ name: 'remote', url: 'https://example.invalid/mcp', headers: { Authorization: 'Bearer test' } });
    try {
      await client.connect();
      assert.deepStrictEqual(await client.listTools(), [descriptor]);
      assert.deepStrictEqual(await client.callTool('lookup', { q: 1 }), { content: [{ type: 'text', text: 'ok' }] });
      assert.strictEqual(calls[0].headers.Accept, 'application/json, text/event-stream');
      assert.strictEqual(calls[2].headers['Mcp-Session-Id'], 'session-1');
      assert.strictEqual(calls[2].headers.Authorization, 'Bearer test');
      assert.deepStrictEqual(calls[3].message.params, { name: 'lookup', arguments: { q: 1 } });
      await client.close();
      assert.strictEqual(calls.length, 4);
    } finally { global.fetch = original; await client.close(); }
  });

  it('uses newline JSON-RPC over stdio and ignores stderr', async () => {
    const original = childProcess.spawn;
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.kill = () => true;
    child.stdin = new Writable({ write(chunk, encoding, callback) {
      const request = JSON.parse(chunk.toString());
      if (request.id) {
        const result = request.method === 'initialize' ? { protocolVersion: '2025-03-26' } : { tools: [descriptor] };
        child.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: request.id, result })}\n`);
      }
      callback();
    } });
    childProcess.spawn = () => child;
    const client = new McpClient({ name: 'local', command: 'fake' });
    try {
      await client.connect();
      child.stderr.write('diagnostic only');
      assert.deepStrictEqual(await client.listTools(), [descriptor]);
    } finally { await client.close(); childProcess.spawn = original; }
  });

  it('rejects duplicate names before registering MCP tools', async () => {
    const registry = { list: () => [{ name: 'service-invoke' }], register: () => assert.fail('must not register') };
    const loader = { loadMcpConfig: async () => [{ server: 'local', tools: [{ name: 'service-invoke', source: 'mcp' }] }] };
    await assert.rejects(() => new McpRegistryService(loader).registerAll(registry), /Duplicate tool/);
  });
});
