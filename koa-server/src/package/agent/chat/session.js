const mongoose = require('../../../db');

const turn = new mongoose.Schema({
  requestId: String,
  question: String,
  answer: String,
  model: String,
  at: Date,
  libraryOnly: Boolean,
  attachments: {type:[String],default:undefined},
  attachmentDigest: String,
  sources: { type:[new mongoose.Schema({ entryId:String, kind:String, title:String, revision:Number, start:Number, end:Number, excerpt:String, score:Number }, { _id:false })], default:undefined },
  knowledgeSearches: { type:[new mongoose.Schema({ query:String, hits:Number, failed:Boolean },{ _id:false })], default:undefined },
}, { _id: false });

const session = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, required: true },
  project: { type: mongoose.Schema.Types.ObjectId, default: null },
  title: { type: String, default: '新对话' },
  model: { type: String, required: true },
  version: { type: Number, default: 0 },
  turns: { type: [turn], default: [] },
  checkpoint: { type: Buffer, select: false },
  progress: new mongoose.Schema({requestId:String, question:String, model:String, text:String,
    usingTool:Boolean, error:String, stopping:Boolean, attachments:{type:[String],default:undefined}},{_id:false}),
  workspace: {type:[new mongoose.Schema({name:String,data:String},{_id:false})],select:false,default:undefined},
  files: {type:[new mongoose.Schema({name:String,size:Number},{_id:false})],default:undefined},
  lockId: String,
  lockUntil: Date,
}, { timestamps: true });
session.index({ owner: 1, updatedAt: -1 });
module.exports = mongoose.model('AgentChatSession', session);
