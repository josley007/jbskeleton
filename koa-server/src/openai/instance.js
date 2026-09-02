const openai = require('./instance_openai');
const azure_openai = require('./instance_azure');

console.log(`USING ${process.env.USE_AZURE ? 'AZURE' : 'OPENAI'}`);

module.exports = process.env.USE_AZURE ? azure_openai : openai;
