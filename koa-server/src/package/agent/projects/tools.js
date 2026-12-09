const { defineTool, jsonSchema } = require('@violoop-ai/agent-sdk');
const { Entry, validId, validText } = require('./library');

function projectTools(project, sessionId, requestId) {
  const scope = { project: project._id };
  function tool(name, description, properties, execute, write = false) {
    return defineTool({ name, description, version: '1', effect: write ? 'write' : 'read',
      replay: write ? 'idempotency_key' : 'safe',
      input: jsonSchema({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false }),
      async execute(args) {
        const value = await execute(args);
        return { kind:'result', result:{ status:value?.error ? 'failed' : 'succeeded', content:[{ type:'text', text:JSON.stringify(value) }] } };
      },
    });
  }
  const string = { type:'string' };
  return [
    tool('search_project', '按标题查找本项目资料与知识，关键词为空返回最近条目。返回条目 id。', { query:string }, async ({ query }) => {
      const filter = { ...scope };
      if (query) filter.title = { $regex: String(query).slice(0,120).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options:'i' };
      return Entry.find(filter).select('_id title kind').sort({ updatedAt:-1 }).limit(40).lean();
    }),
    tool('read_entry', '读取本项目指定条目的原文。', { id:string }, async ({ id }) =>
      validId(id) && await Entry.findOne({ ...scope, _id:id }).select('title body kind source').lean() || { error:'条目不存在' }),
    tool('save_knowledge', '用户要求写入知识库时，将基于已阅读来源的知识存入本项目；每轮最多生成一条。', { title:string, body:string, sourceId:string },
      async ({ title, body, sourceId }) => {
        if (!validText(title,120) || !validText(body,24000) || !validId(sourceId) || !await Entry.exists({ ...scope, _id:sourceId, kind:'source' })) {
          return { error:'请提供有效的项目资料 ID、标题和正文' };
        }
        const key = { ...scope, operation:sessionId + '/' + requestId };
        const entry = await Entry.findOneAndUpdate(key, { $setOnInsert:{
          kind:'knowledge', title:title.trim(), body:body.trim(), source:sourceId, author:'agent',
        } }, { new:true, upsert:true }).select('_id title source');
        return entry.toObject();
      }, true),
  ];
}
module.exports = { projectTools };
