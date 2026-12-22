require('reflect-metadata');
const assert = require('assert');
const { GuardrailService } = require('../../dist/ai/guardrail/guardrail.service');
const { OrchestratorService } = require('../../dist/ai/runtime/orchestrator.service');
const assertions = require('../../dist/ai/eval/assertions');

describe('guardrail and evaluation assertions', () => {
  const guardrail = new GuardrailService({ get: () => ({ blockedkeywords: ['删除数据库'], blockedpatterns: ['rm\\s+-rf'] }) });
  it('checks configured keywords and patterns without treating them as executable commands', () => {
    assert.strictEqual(guardrail.check('请删除数据库').safe, false);
    assert.strictEqual(guardrail.check({ command: 'RM -rf /tmp' }).safe, false);
    assert.strictEqual(guardrail.check('查询数据库').safe, true);
    assert.throws(() => new GuardrailService({ get: () => ({ blockedpatterns: ['['] }) }).check('hello'));
  });
  it('records and returns a refusal before planning, including the streaming step callback', async () => {
    const recorded = [];
    let completed;
    const trace = { createRun: async () => {}, addStep: async (_, step) => recorded.push(step), complete: async result => { completed = result; }, fail: async () => {} };
    const run = new OrchestratorService({ get: () => ({ name: 'agent', skills: [], tools: [] }) }, {}, {}, { plan: () => { throw new Error('unexpected plan'); } }, {}, trace, undefined, guardrail);
    const streamed = [];
    const result = await run.run('agent', '删除数据库', {}, step => streamed.push(step));
    assert.strictEqual(result.steps[0].type, 'guardrail');
    assert.deepStrictEqual(recorded, result.steps);
    assert.deepStrictEqual(streamed, result.steps);
    assert.strictEqual(completed, result);
    assert.ok(result.output);
  });
  it('evaluates step names, blocking and output assertions', () => {
    const steps = [{ type: 'tool', round: 1, name: 'tool.skill' }, { type: 'guardrail', round: 0 }];
    assert.strictEqual(assertions.stepsContain(steps, ['tool.skill']), true);
    assert.strictEqual(assertions.stepsContain([{ tool: 'a' }, { skill: 'b' }], ['b']), true);
    assert.deepStrictEqual(assertions.runAssertions({ runId: 'x', output: '拒绝请求', steps }, { stepsContain: ['tool.skill'], guardrailBlocked: true, outputNotEmpty: true, outputContainsAny: ['拒绝'] }), { pass: true });
    assert.strictEqual(assertions.runAssertions({ runId: 'x', output: ' ', steps: [] }, { outputNotEmpty: true }).pass, false);
    assert.strictEqual(assertions.runAssertions({ runId: 'x', output: 'ok', steps: [] }, { guardrailBlocked: false }).pass, true);
  });
});
