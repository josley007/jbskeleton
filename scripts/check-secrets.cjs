#!/usr/bin/env node
'use strict';

// node scripts/check-secrets.cjs [--worktree]    0 clean, 1 findings, 2 scan failed
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const publicDefaults = new Set([
  'jb-admin/.env',
  'jb-admin/.env.development',
  'koa-server/.env.development',
]);
const template = /\.(?:example|sample|template|dist|tmpl)$/i;
const examples = /(?:^|\/)(?:docs?|examples?|samples?|templates?|__tests__|__fixtures__|tests?|fixtures?|specs?|e2e|mocks?)(?:\/|$)|\.(?:mdx?|rst|adoc)$|(?:\.test|\.spec|SmokeTest)\.[cm]?[jt]sx?$/i;
const keyFile = /(?:\.(?:p12|pfx|pkcs12|pem|key|p8|ppk|jks|keystore|crt|cer|der)|^id_(?:rsa|dsa|ecdsa|ed25519))$/i;

// High-confidence signatures apply even in documentation, fixtures and templates.
const signatures = [
  ['PRIVATE_KEY', /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/],
  ['API_KEY', /\b(?:sk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}|(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}|AIza[0-9A-Za-z_-]{35})/],
  ['ACCESS_TOKEN', /\b(?:gh[pousr]_[a-zA-Z0-9]{30,}|github_pat_[a-zA-Z0-9_]{30,}|glpat-[\w-]{20,}|xox[baprs]-[\w-]{16,}|npm_[A-Za-z0-9]{30,})/],
  ['CLOUD_KEY', /\b(?!AKIAIOSFODNN7EXAMPLE\b)(?:AKIA|ASIA)[A-Z0-9]{16}\b|\bAKID[A-Za-z0-9]{30,}\b/],
  ['JWT_TOKEN', /\beyJ[\w-]{8,}\.eyJ[\w-]{8,}\.[\w-]{12,}/],
];

// Match the name before inspecting the RHS. Bare JS identifiers are references,
// while bare values in dotenv, Compose, YAML and shell files are literals.
const setting = /\b([a-z][\w-]*)\b["']?\]?\s*(?:=(?![=>])|:(?!=)|\|\||\?\?)/gi;
const code = /\.(?:[cm]?[jt]sx?|vue|py|go|java|rs|php|rb)$/i;
const jwtCall = /\b(?:jwt|jsonwebtoken)\.(?:sign|verify)\s*\(\s*(?:\{[^{}]*\}|[^,()]+),\s*/i;

function settingRule(key, name) {
  const normalized = key.replace(/[_-]/g, '').toLowerCase();
  if (/^admin(?:password|passwd|pwd)$/.test(normalized)) return 'ADMIN_PASSWORD';
  if (/^jwt(?:secret|key|signingkey|secretkey)$/.test(normalized)) return 'JWT_SECRET';
  if (normalized === 'secret' && /^jwt\./i.test(name)) return 'JWT_SECRET';
  if (normalized === 'password' && /^initDbData\./i.test(name)) return 'ADMIN_PASSWORD';
  if (/(?:apikey|accesstoken|secretkey|secretaccesskey|accesskeysecret|clientsecret|authtoken)$/.test(normalized)
    || /^(?:mpsecret|mppaymentkey|mptoken|sandboxtoken|githubtoken|gitlabtoken|npmtoken|azurestorageconnectstr|accountkey)$/.test(normalized)) {
    return 'SECRET_VALUE';
  }
}

function literal(rhs, isCode) {
  const value = rhs.trimStart();
  const quoted = /^(["'\x60])((?:\\.|(?!\1)[^\\])*)\1/.exec(value);
  if (quoted) return quoted[2].trim() && !/^(?:\$\{[^}]+\}|\$[\w:]+)$/.test(quoted[2]);
  if (isCode) return /^\d+(?:\s*[,;}]|\s*$)/.test(value);
  return !!value && !/^(?:[$#;]|[{"'\x60]|null\b|~$|(?:process|import\.meta)\.env\b)/i.test(value);
}

function scanLine(line, name, example) {
  for (const [rule, pattern] of signatures) {
    if (pattern.test(line)) return rule;
  }
  if (example || /^\s*(?:#|\/\/|\*|<!--)/.test(line)) return;

  // npm dependency name, not a credential. Only exempt a standalone version entry.
  if (name === 'package-lock.json' && /^\s*"registry-auth-token"\s*:\s*"[~^]?\d+\.\d+\.\d+",?\s*$/.test(line)) return;
  const isCode = code.test(name);
  const call = jwtCall.exec(line);
  if (call && literal(line.slice(call.index + call[0].length), true)) return 'JWT_SECRET';

  for (const match of line.matchAll(setting)) {
    const rule = settingRule(match[1], name);
    if (!rule) continue;
    let rhs = line.slice(match.index + match[0].length);
    // Compose/shell default values such as ${ADMIN_PASSWORD:-...}.
    if (match[0].endsWith(':') && line.slice(match.index - 2, match.index) === '${') {
      if (!rhs.startsWith('-')) continue;
      rhs = rhs.slice(1).split('}', 1)[0];
    }
    if (literal(rhs, isCode)) return rule;
  }
}

function inspect(file, data) {
  const name = path.posix.basename(file);
  const isTemplate = template.test(name);
  if (/^(?:\.env(?:\.|$)|.+\.env$)/i.test(name) && !isTemplate && !publicDefaults.has(file)) {
    return ['ENV_FILE'];
  }
  if (!data.length) return;
  if (keyFile.test(name)) return ['KEY_FILE'];
  const utf16 = data[0] === 0xff && data[1] === 0xfe;
  if (!utf16 && data.includes(0)) return; // Binary, after checking key containers.
  const lines = data.toString(utf16 ? 'utf16le' : 'utf8').split(/\r\n?|\n/);
  const example = isTemplate || examples.test(file);
  for (let i = 0; i < lines.length; i++) {
    const rule = scanLine(lines[i], name, example);
    if (rule) return [rule, i + 1];
  }
}

function git(cwd, ...args) {
  return execFileSync('git', ['--no-optional-locks', '--no-replace-objects', ...args], {
    cwd, env: { ...process.env, GIT_NO_LAZY_FETCH: '1' },
    stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 128 * 1024 * 1024,
  });
}

function* staged(root) {
  // Raw records contain the index blob ID even on an unborn branch. Treat a
  // rename as an addition so a name-only change cannot bypass path rules.
  const records = git(root, 'diff', '--cached', '--raw', '--no-abbrev', '-z',
    '--no-renames', '--no-ext-diff', '--diff-filter=ACMRT', '--').toString().split('\0');
  for (let i = 0; i < records.length - 1; i += 2) {
    const [, mode, , oid] = records[i].split(' ');
    if (mode === '160000') continue; // Submodule commit, not a blob.
    yield [records[i + 1], git(root, 'cat-file', 'blob', oid)];
  }
}

function* worktree(root) {
  const paths = git(root, 'ls-files', '--cached', '--others', '--exclude-standard', '-z');
  // A tracked directory can have been replaced by a symlink or junction.
  // lstat on the final component alone would still read through that link.
  const directories = new Map([[root, true]]);
  function realDirectory(dir) {
    if (!directories.has(dir)) {
      const parent = path.dirname(dir);
      directories.set(dir, parent !== dir && realDirectory(parent)
        && !!fs.lstatSync(dir, { throwIfNoEntry: false })?.isDirectory());
    }
    return directories.get(dir);
  }
  for (const file of new Set(paths.toString().split('\0'))) {
    if (!file) continue;
    const full = path.join(root, file);
    if (!realDirectory(path.dirname(full))) continue;
    const stat = fs.lstatSync(full, { throwIfNoEntry: false });
    if (stat?.isFile()) yield [file, fs.readFileSync(full)];
  }
}

function main(args) {
  if (args.length > 1 || (args.length && args[0] !== '--worktree')) {
    console.error('Usage: node scripts/check-secrets.cjs [--worktree]');
    return 2;
  }
  const root = path.resolve(git(process.cwd(), 'rev-parse', '--show-toplevel').toString().replace(/\r?\n$/, ''));
  const files = args.length ? worktree(root) : staged(root);
  let count = 0;
  for (const [file, data] of files) {
    const finding = inspect(file, data);
    if (!finding) continue;
    const [rule, line] = finding;
    console.error(JSON.stringify({ file, line, rule }));
    count++;
  }
  if (count) console.error('Secret check blocked: ' + count + ' file(s).');
  return count ? 1 : 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch {
  // Git errors, exceptions and source excerpts can all contain credentials.
  console.error('Secret check failed. Verify repository access and file readability.');
  process.exitCode = 2;
}
