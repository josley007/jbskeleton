const OpenAi = require('openai');
const { HttpsProxyAgent } = require('https-proxy-agent');

const API_KEY = process.env.OPENAI_API_KEY;
const PROXY_URL = process.env.HTTPS_PROXY || process.env.HTTP_PROXY || '';
const TIME_OUT = 60000;

const options = {
  apiKey: API_KEY,
  timeout: TIME_OUT,
};

if (PROXY_URL) {
  options.httpAgent = new HttpsProxyAgent(PROXY_URL);
}

const openai = new OpenAi(options);

module.exports = openai;
