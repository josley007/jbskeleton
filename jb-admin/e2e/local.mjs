import { lstatSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);

export function localUrl(value, protocols = ['http:', 'https:']) {
  const url = new URL(value);
  if (!protocols.includes(url.protocol) || !loopback.has(url.hostname)
    || (url.protocol !== 'mongodb:' && (url.username || url.password))) {
    throw new Error('Local test target required');
  }
  return url;
}

function origin(value) {
  const url = localUrl(value);
  if (url.pathname !== '/' || url.search || url.hash) throw new Error('Expected an origin');
  return url.origin;
}

export function smokeSettings(env = process.env, root = new URL('../../', import.meta.url)) {
  // Validate both destinations before opening any credential file.
  const base = origin(env.BASE_URL ?? 'http://localhost:5173');
  const vite = env.E2E_MODE === 'dev' || (!env.E2E_MODE && new URL(base).port === '5173');
  const api = origin(env.API_URL ?? (vite ? 'http://localhost:16000' : base));
  const mode = env.E2E_MODE ?? (api === base ? 'compose' : 'dev');
  if (!['dev', 'compose'].includes(mode)) throw new Error('Invalid E2E_MODE');
  const user = env.E2E_USER || 'admin';
  let password = user === 'admin' ? env.ADMIN_PASSWORD ?? env.E2E_PWD : env.E2E_PWD;
  if (user === 'admin' && password === undefined) {
    // Read just this project's file. Never fall through to the other deployment.
    const file = new URL(mode === 'dev' ? 'koa-server/.env.local' : '.env', root);
    const stat = lstatSync(file);
    if (!stat.isFile() || stat.nlink !== 1) throw new Error('Expected a private configuration file');
    const source = readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replace(/=[ \t]+(?=\r?$)/gm, '=');
    password = parseEnv(source).ADMIN_PASSWORD;
  }
  if (!password?.trim()) throw new Error('Missing test password');
  return { base, api, user, password };
}

export function localFetch(url, options) {
  return fetch(localUrl(url), { ...options, redirect: 'error' });
}

export function childEnvironment() {
  // The browser, Vite and code generator never need the caller's login secrets.
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^(ADMIN_PASSWORD|E2E_PWD|JWT_SECRET|SANDBOX_TOKEN|AGENT_API_KEY|EMBEDDING_API_KEY|MONGO_URL|TEST_MONGO_URL|DEBUG|PWDEBUG)$/i.test(key)) {
      delete env[key];
    }
  }
  return env;
}

export async function launchChrome() {
  // Playwright reads debug settings at import time. Protocol traces include form values.
  delete process.env.DEBUG;
  delete process.env.PWDEBUG;
  const { chromium } = await import('playwright-core');
  return chromium.launch({ channel: 'chrome', headless: true, env: childEnvironment() });
}

// A local UI can point at a remote API. Check the actual browser requests too.
export async function guardBrowser(context, base, api) {
  const allowed = new Set([localUrl(base).origin, localUrl(api).origin]);
  await context.route('**/*', async route => {
    const request = route.request();
    const target = new URL(request.url());
    if (!allowed.has(target.origin)) return route.abort();
    // Playwright routes only the first hop of a redirect chain. Do not let a
    // 307/308 forward a login body. Leave streaming responses unbuffered.
    const streaming = /^\/agent\/sessions\/(?:tmp-)?[a-f0-9]{24}\/messages$/i.test(target.pathname);
    if (!streaming && !['GET', 'HEAD', 'OPTIONS'].includes(request.method())) {
      try {
        const response = await route.fetch({ maxRedirects: 0 });
        if (response.status() >= 300 && response.status() < 400) return route.abort();
        return route.fulfill({ response });
      } catch {
        return route.abort();
      }
    }
    return route.continue();
  });
}
