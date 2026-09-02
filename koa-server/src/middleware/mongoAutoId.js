const mongoose = require('mongoose');

const CounterSchema = new mongoose.Schema({
  name: {
    type: String,
    default: '',
  },
  seq: {
    type: Number,
    default: 0,
  },
});

const CounterModel = mongoose.model('IdCounter', CounterSchema);

module.exports = {
  schema: CounterSchema,
  model: CounterModel,
  hook: async (schema, {
    business, startsAt = 1, step = 1,
  } = {}) => {
    // eslint-disable-next-line func-names
    schema.pre('save', async function (next) {
      if (this.isNew) {
        try {
          let counter = await CounterModel.findOneAndUpdate({
            name: business,
          }, {
            $inc: {
              seq: step,
            },
          }, {
            new: true,
          });
          if (!counter) {
            counter = await CounterModel.create({
              name: business,
              seq: startsAt,
            });
          }
          this.id = counter.seq;
        } catch (error) {
          next(error);
        }
      }
      next();
    });
  },
};
