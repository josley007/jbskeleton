import { model, Schema, type Types } from 'mongoose';
import type { __Entity__Input } from '../../contracts/__name__';

type Row = __Entity__Input & { createdBy?: Types.ObjectId; updatedBy?: Types.ObjectId };

const schema = new Schema<Row>({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  status: { type: String, enum: ['active', 'inactive'], required: true, default: 'active' },
  createdBy: { type: Schema.Types.ObjectId, ref: 'Account' },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'Account' },
}, { timestamps: true, strict: 'throw' });

export default model<Row>('Business__Entity__', schema, 'business___name__');
