const OpenAi = require('openai');
const { HttpsProxyAgent } = require('https-proxy-agent');

const API_KEY = process.env.OPENAI_API_KEY;
const PROXY_URL = 'http://localhost:7890';
const TIME_OUT = 60000;

const options = {
  apiKey: API_KEY,
  timeout: TIME_OUT,
};

if (process.env.NODE_ENV === 'development') {
  options.httpAgent = new HttpsProxyAgent(PROXY_URL);
}

const openai = new OpenAi(options);

module.exports = openai;
