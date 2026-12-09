const { randomBytes } = require('node:crypto');
const Session = require('./session');

const fields = '_id project title model version updatedAt';
const temporary = new Map();
const lifetime = 2 * 60 * 60 * 1000;
function expire() {
  const now = Date.now();
  for (const [id, row] of temporary) {
    if (now - row.updatedAt.getTime() > lifetime && !(row.lockUntil > now)) temporary.delete(id);
  }
}
function temporaryRow(filter) {
  expire();
  const row = temporary.get(filter._id);
  return row && String(row.owner) === String(filter.owner) ? row : null;
}
function isTemporary(id) { return String(id).startsWith('tmp-'); }
function summary(row) {
  const { _id, project, title, model, version, updatedAt } = row;
  return { _id, project, title, model, version, updatedAt, storage:isTemporary(_id) ? 'memory' : 'mongodb' };
}
async function create(owner, project, model, storage) {
  if (storage === 'mongodb') return Session.create({ owner, project, model });
  expire();
  if (temporary.size >= 256 || [...temporary.values()].filter(row => String(row.owner) === String(owner)).length >= 16) {
    return null;
  }
  const row = { _id:'tmp-' + randomBytes(12).toString('hex'), owner, project, model,
    title:'新对话', version:0, turns:[], updatedAt:new Date() };
  temporary.set(row._id,row);
  return row;
}
async function list(owner, project) {
  expire();
  const persistent = await Session.find({ owner, project }).select(fields).lean();
  const memory = [...temporary.values()].filter(row => String(row.owner) === String(owner) && String(row.project) === String(project));
  return [...persistent, ...memory].map(summary).sort((a,b) => b.updatedAt - a.updatedAt || String(b._id).localeCompare(String(a._id)));
}
function get(filter) {
  return isTemporary(filter._id) ? temporaryRow(filter) : Session.findOne(filter).select(fields + ' turns files progress lockUntil lockId');
}
function acquire(filter, version, requestId, lockId, progress) {
  const lockUntil = new Date(Date.now()+180000);
  if (isTemporary(filter._id)) {
    const row = temporaryRow(filter);
    if (!row || row.version !== version || row.lockUntil > Date.now() || row.turns.some(t => t.requestId === requestId)) return null;
    Object.assign(row, { lockId, lockUntil, progress });
    return row;
  }
  return Session.findOneAndUpdate({ ...filter, version, 'turns.requestId':{ $ne:requestId },
    $or:[{ lockUntil:null },{ lockUntil:{ $lt:new Date() } }] }, { $set:{ lockId, lockUntil, progress } }, { new:true, timestamps:false }).select('+checkpoint +workspace');
}
function commit(filter, version, lockId, changes, turn) {
  if (isTemporary(filter._id)) {
    const row = temporaryRow(filter);
    if (!row || row.lockId !== lockId || row.progress?.stopping || row.version !== version) return null;
    Object.assign(row, changes, { version:version+1, updatedAt:new Date(), lockId:null, lockUntil:null });
    delete row.progress;
    row.turns.push(turn);
    return row;
  }
  return Session.findOneAndUpdate({ ...filter, version, lockId, 'progress.stopping':{$ne:true} }, {
    $set:changes, $push:{ turns:turn }, $inc:{ version:1 }, $unset:{ lockId:1,lockUntil:1,progress:1 }
  }, { new:true }).select(fields + ' turns files');
}
async function saveInputs(filter,version,lockId,workspace,files) {
  if (isTemporary(filter._id)) {
    const row = temporaryRow(filter);
    if (row?.version !== version || row.lockId !== lockId || row.progress?.stopping) return false;
    Object.assign(row,{workspace,files});
    return true;
  }
  const result = await Session.updateOne({...filter,version,lockId,'progress.stopping':{$ne:true}},{$set:{workspace,files}});
  return !!result.matchedCount;
}
async function file(filter, name) {
  if (typeof name !== 'string') return null;
  const row = isTemporary(filter._id) ? temporaryRow(filter) : await Session.findOne(filter,{workspace:{$elemMatch:{name}}}).lean();
  return row?.workspace?.find(item => item.name === name);
}
function updateProgress(filter,lockId,text,usingTool) {
  if (isTemporary(filter._id)) {
    const row = temporaryRow(filter);
    if (row?.lockId === lockId) Object.assign(row.progress,{text,usingTool});
    return;
  }
  return Session.updateOne({...filter,lockId},{$set:{'progress.text':text,'progress.usingTool':usingTool}},{timestamps:false});
}
function running(filter,lockId) {
  if (isTemporary(filter._id)) {
    const row = temporaryRow(filter);
    return row?.lockId === lockId && !row.progress.stopping;
  }
  return Session.exists({...filter,lockId,'progress.stopping':{$ne:true}});
}
async function stop(filter, requestId) {
  if (isTemporary(filter._id)) {
    const row = temporaryRow(filter);
    if (!row?.lockId || row.progress?.requestId !== requestId) return false;
    row.progress.stopping = true;
    return true;
  }
  const result = await Session.updateOne({...filter,lockId:{$ne:null},'progress.requestId':requestId},
    {$set:{'progress.stopping':true}},{timestamps:false});
  return !!result.matchedCount;
}
function unlock(filter, lockId, error) {
  if (isTemporary(filter._id)) {
    const row = temporaryRow(filter);
    if (row?.lockId === lockId) {
      Object.assign(row,{ lockId:null, lockUntil:null });
      row.progress.error = error;
    }
    return;
  }
  return Session.updateOne({ ...filter, lockId },{ $unset:{ lockId:1,lockUntil:1 },$set:{'progress.error':error} },{ timestamps:false });
}
module.exports = { create, list, get, acquire, commit, unlock, summary, file, updateProgress, stop, running, saveInputs };
