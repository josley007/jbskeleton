const { AzureOpenAI } = require('openai');
const { HttpsProxyAgent } = require('https-proxy-agent');

if (!process.env.AZURE_OPENAI_API_ENDPOINT) {
  throw new Error('OPENAI_API_ENDPOINT is not set');
} else if (!process.env.AZURE_OPENAI_API_KEY) {
  throw new Error('OPENAI_API_KEY is not set');
} else if (!process.env.AZURE_OPENAI_API_VERSION) {
  throw new Error('OPENAI_API_VERSION is not set');
} else if (!process.env.AZURE_OPENAI_API_DEPLOYMENT) {
  throw new Error('OPENAI_API_DEPLOYMENT is not set');
}
const ENDPOINT = process.env.AZURE_OPENAI_API_ENDPOINT;
const API_KEY = process.env.AZURE_OPENAI_API_KEY;
const API_VERSION = process.env.AZURE_OPENAI_API_VERSION;
const API_DEPLOYMENT = process.env.AZURE_OPENAI_API_DEPLOYMENT;
const PROXY_URL = process.env.HTTPS_PROXY || process.env.HTTP_PROXY || '';
const TIME_OUT = 60000;

const options = {
  endpoint: ENDPOINT,
  apiKey: API_KEY,
  apiVersion: API_VERSION,
  deployment: API_DEPLOYMENT,
  timeout: TIME_OUT,
};

if (PROXY_URL) {
  options.httpAgent = new HttpsProxyAgent(PROXY_URL);
}

const openai = new AzureOpenAI(options);

module.exports = openai;
