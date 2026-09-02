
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
}, {
  strict: false,
  timestamps: {
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
  },
});

schema.plugin(require('mongoose-autopopulate'));

module.exports = mongoose.model('Api', schema);
