const { defineTool, jsonSchema } = require('@violoop-ai/agent-sdk');
const { owned, validText } = require('../package/agent/projects/library');
const { retrieve } = require('../package/agent/projects/retrieval');

// Create once per agent run. Project and principal come from the authenticated caller.
function createKnowledgeSearchTool({ projectId, userId, sources = [], searches = [] }) {
  function result(status, value) {
    return { kind:'result', result:{ status, content:[{ type:'text', text:JSON.stringify(value) }] } };
  }
  return defineTool({
    name:'search_knowledge', version:'1', effect:'read', replay:'safe',
    description:'通过向量相似度检索当前项目的知识条目和原始资料。用自然语言描述要查的内容，返回带引用编号的片段。无命中时返回空数组。',
    input:jsonSchema({ type:'object', additionalProperties:false, required:['query'],
      properties:{ query:{ type:'string', minLength:1, maxLength:1000 } } }),
    async execute({ query }) {
      if (!validText(query,1000)) return result('failed',{error:'请提供 1 到 1000 字的检索问题'});
      const project = userId && await owned(userId,String(projectId));
      if (!project || project.knowledgeSearchEnabled === false) return result('failed',{error:'当前项目未启用知识库检索工具'});
      try {
        const hits = await retrieve(project._id, query.trim(), ['knowledge','source']);
        const passages = hits.map(hit => {
          let index = sources.findIndex(s => s.entryId === hit.entryId && s.revision === hit.revision && s.start === hit.start && s.end === hit.end);
          if (index < 0) { index = sources.length; sources.push(hit); }
          return { number:index+1, id:hit.entryId, kind:hit.kind, title:hit.title, excerpt:hit.excerpt, score:hit.score };
        });
        searches.push({query:query.trim(), hits:hits.length});
        return result('succeeded',{passages});
      } catch (error) {
        if (error.status !== 503) throw error;
        searches.push({query:query.trim(), failed:true});
        return result('failed',{error:error.message});
      }
    },
  });
}
module.exports = { createKnowledgeSearchTool };
