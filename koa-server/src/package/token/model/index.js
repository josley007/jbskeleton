
const mongoose = require('../../../db');

const {
  Schema,
} = mongoose;

const schema = new Schema({
  value: String,
  expierdAt: Date,
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Account',
    autopopulate: true,
  },
}, {
  strict: false,
  timestamps: {
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
  },
});

schema.plugin(require('mongoose-autopopulate'));

module.exports = mongoose.model('Token', schema);
