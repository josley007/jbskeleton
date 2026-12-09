const { createAgent } = require('@violoop-ai/agent-sdk');
const { openai } = require('@violoop-ai/agent-sdk/providers');

function configuredModel() {
  if (!process.env.AGENT_API_KEY) {
    throw Object.assign(new Error('请先在服务端配置 AGENT_API_KEY。'), { status: 503 });
  }
  return openai(process.env.AGENT_MODEL || 'gpt-4.1-mini', {
    apiKey: process.env.AGENT_API_KEY,
    baseURL: process.env.AGENT_BASE_URL || undefined,
    protocol: 'chat_completions',
  });
}

// One business action owns its agent, caller identity and in-memory session.
async function runBusinessAgent(definition, { input, userId, context = {}, model, signal }) {
  if (!userId) throw Object.assign(new Error('请先登录'), { status: 401 });
  const deadline = AbortSignal.timeout(60000);
  const agent = createAgent({
    ...definition,
    model: model || configuredModel(),
    principal: { principalKey: String(userId), scopeKey: definition.id },
  });
  try {
    const result = await agent.generate(input, {
      context, signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
    });
    if (result.outcome.kind !== 'completed') {
      throw new Error('Agent execution did not complete', { cause: result.outcome });
    }
    return result;
  } finally {
    await agent.close();
  }
}

module.exports = { runBusinessAgent };
