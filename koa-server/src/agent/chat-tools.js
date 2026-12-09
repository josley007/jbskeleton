const { projectTools } = require('../package/agent/projects/tools');
const { createKnowledgeSearchTool } = require('./knowledge');

// This is the host's registration point for interactive chat.
// Only tools in the returned array are advertised to the model.
function buildChatTools({ project, userId, sessionId, requestId, sources, searches }) {
  if (!project) return [];
  const tools = projectTools(project, sessionId, requestId);
  if (project.knowledgeSearchEnabled !== false) {
    tools.push(createKnowledgeSearchTool({ projectId:project._id, userId, sources, searches }));
  }
  return tools;
}
module.exports = { buildChatTools };
