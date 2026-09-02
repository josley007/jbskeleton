const mongoose = require('../../../db');

const {
  Schema,
} = mongoose;

const schema = new Schema({
  name: { type: String, unique: true },
  title: String,
  permission: [String],
  default: {
    type: Number,
    default: 0,
  },
}, {
  strict: false,
  timestamps: {
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
  },
});

schema.plugin(require('mongoose-autopopulate'));

module.exports = mongoose.model('Role', schema);
