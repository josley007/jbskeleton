const mongoose = require('../../../db');

const {
  Schema,
} = mongoose;

const schema = new Schema({
  path: String,
  method: String,
  model: String,
  actionName: String,
  role: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Role',
    autopopulate: true,
  },
  index: {
    default: 0,
    type: Number,
  },
  auth: {
    type: Number,
    default: 2, // 0: no auth, 1: auth, 2: anonymous
  },
  // 启动扫描时如果这条记录对应的路由已经不存在了，就标记为 true。
  // 只标记不删除：模块被临时 -disable 或路径改回来时，之前配好的 auth / Right 不会丢。
  deprecated: {
    type: Boolean,
    default: false,
  },
}, {
  strict: false,
  timestamps: {
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
  },
});

schema.plugin(require('mongoose-autopopulate'));

module.exports = mongoose.model('Api', schema);
