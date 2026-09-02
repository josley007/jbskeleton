const Model = require('../model');

async function recordMappingApi({
  path, method, model, index = 0, actionName, name, description,
} = {}) {
  if (!path || !method) return;
  const lastIndex = path.lastIndexOf('/');
  if (lastIndex === path.length - 1) path = path.substring(0, path.length - 1);
  const record = await Model.findOne({
    path, method,
  });
  if (!record) {
    const _model = new Model({
      path,
      method,
      model,
      index,
      name,
      description,
      actionName,
      auth: path.indexOf('login') !== -1 ? 0 : 2,
    });
    _model.save();
  } else if (record.name !== name
      || record.actionName !== actionName
      || record.description !== description) {
    Model.findByIdAndUpdate(record._id, { name, description, actionName }, {}).exec();
  }
}

module.exports = {
  recordMappingApi,
};
