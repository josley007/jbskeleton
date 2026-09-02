const Agenda = require('agenda');
const log = require('../../util/log');

const logger = log.log4js.getLogger('jobs');

const { MONGO_URL, MONGO_URL_AGENDA } = process.env;
const { MONGO_DBNAME } = process.env;

const url = MONGO_URL_AGENDA || MONGO_URL;
// if (process.env.NODE_ENV === 'development') {
//   url = `${MONGO_URL}/${MONGO_DBNAME}?authSource=admin`;
// }

const agenda = new Agenda({
  db: {
    address: url,
    collection: 'jobs',
  },
});

agenda.define('test', async (job, done) => {
  const { data } = job.attrs;
  logger.log('test =====', data);
  done();
});

agenda.on('ready', () => {
  agenda.start();
  logger.log('Agenda is ready');
});

agenda.on('error', (error) => {
  logger.error('Agenda error:', error);
});

agenda.start();

module.exports = agenda;
