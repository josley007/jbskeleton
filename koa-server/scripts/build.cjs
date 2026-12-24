const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const checkOnly = process.argv.includes('--noEmit');
// 兼容尚未重装后端依赖的工作区，只复用仓库内同版本的前端编译器。
const version = require('../package.json').devDependencies.typescript;
const compiler = [root, path.resolve(root, '../jb-admin')]
  .map((dir) => path.join(dir, 'node_modules/typescript'))
  .find((dir) => fs.existsSync(path.join(dir, 'package.json'))
    && require(path.join(dir, 'package.json')).version === version);

if (!compiler) {
  console.error(`缺少 TypeScript ${version}，请在 koa-server 运行 npm ci。`);
  process.exit(1);
}

const args = [path.join(compiler, 'bin/tsc'), '-p', 'tsconfig.json'];
if (checkOnly) args.push('--noEmit');
const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' });
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

// dist/src 专用于 TS 产物。只在成功构建后清理已改名或删除的模块。
const output = path.join(root, 'dist/src');
if (!checkOnly && fs.existsSync(output)) {
  for (const entry of fs.readdirSync(output, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.js')) continue;
    const file = path.join(entry.parentPath, entry.name);
    const source = path.join(root, 'src', path.relative(output, file).replace(/\.js$/, '.ts'));
    if (!fs.existsSync(source)) fs.unlinkSync(file);
  }
}
