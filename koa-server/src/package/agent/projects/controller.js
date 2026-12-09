const { Project, Entry, owned, validId, validText } = require('./library');
const { indexSource } = require('./retrieval');
function projectRoute(handler) {
  return async ctx => {
    if (!ctx.user?._id) return ctx.error(401, '请先登录');
    const project = ctx.params.project ? await owned(ctx.user._id, ctx.params.project) : null;
    if (ctx.params.project && !project) return ctx.error(404, '项目不存在');
    return handler(ctx, project);
  };
}
async function writeEntry(ctx, project) {
  const { title, body, kind, revision } = ctx.request.body || {};
  if (!validText(title, 120) || !validText(body, 24000) || !['source','knowledge'].includes(kind)) {
    return ctx.error(400, '请填写标题和正文，正文最多 24000 字');
  }
  const data = { title: title.trim(), body: body.trim() };
  try { Object.assign(data, await indexSource(data.title, data.body)); }
  catch (err) { if (err.status === 503) return ctx.error(503,err.message); throw err; }
  if (ctx.params.entry) {
    if (!validId(ctx.params.entry) || !Number.isSafeInteger(revision)) return ctx.error(400, '条目版本无效');
    const saved = await Entry.findOneAndUpdate({ _id: ctx.params.entry, project: project._id, kind, revision },
      { $set: data, $inc: { revision: 1 } }, { new: true });
    return saved ? ctx.success(saved) : ctx.error(409, '条目已变更，请重新打开');
  }
  const created = await Entry.create({ ...data, project: project._id, kind, author: 'user' });
  const { vectors, vectorVersion, ...entry } = created.toObject();
  return ctx.success(entry);
}
module.exports = {
  '我的项目@GET /projects': projectRoute(async ctx => ctx.success(await Project.find({ owner: ctx.user._id }).sort({ updatedAt: -1 }).lean())),
  '创建项目@POST /projects': projectRoute(async ctx => {
    const { name, goal = '' } = ctx.request.body || {};
    if (!validText(name, 80) || typeof goal !== 'string' || goal.length > 2000) return ctx.error(400, '项目名称最多 80 字，目标最多 2000 字');
    return ctx.success(await Project.create({ owner: ctx.user._id, name: name.trim(), goal: goal.trim() }));
  }),
  '项目详情@GET /projects/:project': projectRoute(async (ctx, project) => ctx.success(project)),
  '配置知识库检索@PUT /projects/:project/tools/knowledge': projectRoute(async (ctx, project) => {
    const enabled = ctx.request.body?.enabled;
    if (typeof enabled !== 'boolean') return ctx.error(400, '请指定工具的启用状态');
    const updated = await Project.findOneAndUpdate({ _id:project._id, owner:ctx.user._id },
      { $set:{ knowledgeSearchEnabled:enabled } },{ new:true }).lean();
    return updated ? ctx.success(updated) : ctx.error(404, '项目不存在');
  }),
  '项目目录@GET /projects/:project/entries': projectRoute(async (ctx, project) =>
    ctx.success(await Entry.find({ project: project._id }).select('-body -operation').sort({ updatedAt: -1 }).lean())),
  '项目条目@GET /projects/:project/entries/:entry': projectRoute(async (ctx, project) => {
    const entry = validId(ctx.params.entry) && await Entry.findOne({ _id: ctx.params.entry, project: project._id }).select('-operation').lean();
    return entry ? ctx.success(entry) : ctx.error(404, '条目不存在');
  }),
  '新建项目条目@POST /projects/:project/entries': projectRoute(writeEntry),
  '编辑项目条目@PUT /projects/:project/entries/:entry': projectRoute(writeEntry),
};
