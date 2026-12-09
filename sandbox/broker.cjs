// Run on a trusted execution host. This endpoint exclusively accepts a bounded Python job.
const http = require('node:http');
const { randomUUID, timingSafeEqual } = require('node:crypto');
const { spawn, execFile } = require('node:child_process');
const token = process.env.SANDBOX_TOKEN;
if (!token || token.length < 32) throw Error('Set SANDBOX_TOKEN to at least 32 random characters');
const expected = Buffer.from('Bearer ' + token);
const limit = 6 * 1024 * 1024;
const maxConcurrent = Number(process.env.SANDBOX_MAX_CONCURRENT || 4);
if (!Number.isInteger(maxConcurrent) || maxConcurrent < 1 || maxConcurrent > 32) {
  throw Error('SANDBOX_MAX_CONCURRENT must be an integer between 1 and 32');
}
const image = process.env.SANDBOX_IMAGE || 'jb-session-python:local';
let active = 0;
function run(body,signal) {
  return new Promise((resolve, reject) => {
    const name = 'jb-session-' + randomUUID();
    const args = ['run','--rm','-i','--pull=never','--name',name,'--network=none','--read-only',
      '--cap-drop=ALL','--security-opt=no-new-privileges','--pids-limit=32','--cpus=1',
      '--memory=256m','--memory-swap=256m','--log-driver=none','--ulimit','nofile=128:128',
      '--user=65534:65534','--tmpfs','/workspace:rw,noexec,nosuid,nodev,size=16m,mode=0700,uid=65534,gid=65534',
      '--tmpfs','/tmp:rw,noexec,nosuid,nodev,size=8m,mode=1777'];
    if (process.env.SANDBOX_RUNTIME) args.push('--runtime', process.env.SANDBOX_RUNTIME);
    args.push(image);
    const child = spawn('docker', args, {windowsHide:true, stdio:['pipe','pipe','ignore']});
    const chunks = [];
    let size = 0, failed = false;
    function stop() {
      if (failed) return;
      failed = true;
      child.kill();
      execFile('docker',['rm','-f',name],{timeout:8000,windowsHide:true},()=>{});
    }
    signal.addEventListener('abort',stop,{once:true});
    if (signal.aborted) stop();
    const timer = setTimeout(stop, 30000);
    child.stdout.on('data', chunk => {
      size += chunk.length;
      if (size <= limit) chunks.push(chunk);
      else if (!failed) stop();
    });
    child.stdin.on('error',()=>{});
    child.on('error', error => {clearTimeout(timer); signal.removeEventListener('abort',stop); reject(error);});
    child.on('close', code => {
      clearTimeout(timer);
      signal.removeEventListener('abort',stop);
      if (failed || code !== 0) reject(Error('Execution timed out or failed'));
      else resolve(Buffer.concat(chunks));
    });
    child.stdin.end(body);
  });
}
const server = http.createServer(async (req,res) => {
  const header = Buffer.from(req.headers.authorization || '');
  if (header.length !== expected.length || !timingSafeEqual(header,expected)) return res.writeHead(403).end();
  if (req.url !== '/execute' || req.method !== 'POST') return res.writeHead(404).end();
  if (active >= maxConcurrent) return res.writeHead(429).end();
  active++;
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > limit) return res.writeHead(413).end();
      chunks.push(chunk);
    }
    const body = Buffer.concat(chunks);
    const input = JSON.parse(body);
    if (typeof input.code !== 'string' || input.code.length > 24000 || !Array.isArray(input.files) || input.files.length > 32) return res.writeHead(400).end();
    const control = new AbortController();
    res.once('close',()=>{ if (!res.writableEnded) control.abort(); });
    if (res.destroyed) return;
    const output = await run(body,control.signal);
    res.writeHead(200,{'Content-Type':'application/json'}).end(output);
  } catch { res.writeHead(502).end(); }
  finally { active--; }
});
server.requestTimeout = 15000;
server.listen(Number(process.env.SANDBOX_PORT || 18087),process.env.SANDBOX_BIND || '127.0.0.1');
