const { test } = require('node:test');
const assert = require('node:assert/strict');
const { defineTool, jsonSchema } = require('@violoop-ai/agent-sdk');
const { scriptedModel } = require('@violoop-ai/agent-sdk/testing');
const { runBusinessAgent } = require('./run');

test('a trusted business tool runs within the SDK loop', async () => {
  let calls = 0;
  const countRecords = defineTool({
    name: 'count_records', version: '1', description: '计数', effect: 'read', replay: 'safe',
    input: jsonSchema({ type: 'object', additionalProperties: false, properties: {} }),
    async execute() {
      calls++;
      return { kind: 'result', result: { status: 'succeeded', content: [{ type: 'text', text: '27' }] } };
    },
  });
  let sawToolResult = false;
  const model = scriptedModel([
    { calls: [{ name: 'count_records', callId: 'count-1', input: {} }] }, { text: '共 27 条' },
  ], { onRequest(req) { if (JSON.stringify(req.payload).includes('27')) sawToolResult = true; } });
  const definition = { id: 'records', instructions: '调用业务工具查询记录。', tools: [countRecords] };
  const result = await runBusinessAgent(definition, { userId: 'tester', input: '有多少条记录？', model });
  assert.equal(result.text, '共 27 条');
  assert.equal(calls, 1);
  assert.equal(sawToolResult, true);
  await assert.rejects(runBusinessAgent(definition, { input: '查询', model }), { status: 401 });
});
