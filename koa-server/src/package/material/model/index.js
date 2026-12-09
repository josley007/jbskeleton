const mongoose = require('../../../db');

const attachment = new mongoose.Schema({
  path: { type: String, required: true },
  name: { type: String, required: true },
  size: Number,
  type: String,
}, { _id: false });

module.exports = mongoose.model('Material', new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  desc: String,
  attachments: [attachment],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Account' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Account' },
}, { timestamps: true }));
