const mongoose = require('../../../db');
const { Schema } = mongoose;
const Project = mongoose.model('AgentProject', new Schema({
  owner: { type: Schema.Types.ObjectId, required: true, index: true },
  name: { type: String, required: true }, goal: String,
  knowledgeSearchEnabled: { type:Boolean, default:true },
}, { timestamps: true }));
const entrySchema = new Schema({
  project: { type: Schema.Types.ObjectId, required: true, index: true },
  kind: { type: String, enum: ['source', 'knowledge'], required: true },
  vectorVersion:{ type:String, select:false },
  vectors:{ type:[new Schema({ start:Number, end:Number, vector:Buffer },{ _id:false })], select:false, default:undefined },
  title: String, body: String, source: Schema.Types.ObjectId,
  author: { type: String, enum: ['user', 'agent'] }, operation: String, revision: { type: Number, default: 0 },
}, { timestamps: true });
entrySchema.index({ project: 1, operation: 1 }, { unique: true, partialFilterExpression: { operation: { $type: 'string' } } });
entrySchema.index({ project:1, kind:1 });
const Entry = mongoose.model('AgentProjectEntry', entrySchema);
const validId = value => typeof value === 'string' && /^[0-9a-f]{24}$/i.test(value);
const validText = (value, max) => typeof value === 'string' && !!value.trim() && value.length <= max;
function owned(owner, id) { return validId(id) ? Project.findOne({ owner, _id: id }).lean() : null; }
module.exports = { Project, Entry, owned, validId, validText };
