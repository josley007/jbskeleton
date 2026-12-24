'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const routes = 'jb-admin/src/router/routes.ts';
const menu = 'jb-admin/src/menu/index.ts';

function validate(name) {
  // home mounts at /, and the legacy API registry treats paths containing login as public.
  if (!name || name.length > 48 || !/^[a-z][a-z0-9]*(?:-[a-z][a-z0-9]*)*$/.test(name)
    || /^(con|prn|aux|nul|com[0-9]|lpt[0-9]|home|register|resetpwd|changepwd|parsetoken|admin|crud|constructor|prototype)$/.test(name)
    || name.includes('login') || name.endsWith('-disable')) {
    throw new Error('模块名须为非保留的小写英文短横线名称，例如 product 或 sales-order（最长 48 字符）');
  }
}

// Every path is constructed from constants and one validated segment. Never follow a
// directory junction, symlink (including broken links), or symlinked registry file.
function inspect(relative) {
  let current = root;
  let stat;
  for (const part of relative.split('/')) {
    current = path.join(current, part);
    stat = fs.lstatSync(current, { throwIfNoEntry: false });
    if (!stat) return undefined;
    if (stat.isSymbolicLink()) throw new Error('拒绝链接路径 ' + relative);
  }
  return stat;
}

function read(file) {
  if (!inspect(file)?.isFile()) throw new Error('缺少文件 ' + file);
  return fs.readFileSync(path.join(root, file), 'utf8');
}

function insert(file, declaration, entry, url, component) {
  const before = read(file);
  const matches = [...before.matchAll(declaration)];
  if (matches.length !== 1) throw new Error('无法唯一定位导出数组 ' + file);
  const duplicate = new RegExp("['\"`](" + url + "/?|" + component + ")['\"`]", 'i');
  if (duplicate.test(before)) {
    throw new Error('路由或菜单已存在 ' + url);
  }
  const start = matches[0].index + matches[0][0].length;
  const end = before.slice(start).search(/^\];?[ \t]*$/m);
  const content = before.slice(start, start + end).trimEnd();
  if (end === -1 || (content && !content.endsWith(','))) throw new Error('请检查导出数组结尾 ' + file);
  const index = start + end;
  const eol = before.includes('\r\n') ? '\r\n' : '\n';
  const after = before.slice(0, index) + entry.replaceAll('\n', eol) + eol + before.slice(index);
  return { file, before, after };
}

function plan(name) {
  const entity = name.split('-').map((part) => part[0].toUpperCase() + part.slice(1)).join('');
  const component = 'Business' + entity;
  const url = '/business/' + name;
  const server = 'koa-server/src/package/' + name;
  const views = 'jb-admin/src/views/business';
  const client = views + '/' + name;
  const contract = 'koa-server/src/contracts/' + name + '.ts';
  for (const dir of ['koa-server/src/package', 'koa-server/src/contracts', 'jb-admin/src/views']) {
    if (!inspect(dir)?.isDirectory()) throw new Error('缺少目录 ' + dir);
  }
  const business = inspect(views);
  if (business && !business.isDirectory()) throw new Error('页面目录无效');
  for (const target of [server, contract, client]) {
    if (inspect(target)) throw new Error('目标已存在 ' + target);
  }

  const files = [
    [contract, 'contract.ts'],
    [server + '/model.ts', 'model.ts'],
    [client + '/api.ts', 'api.ts'],
    [client + '/crud.ts', 'crud.ts'],
    [client + '/index.vue', 'index.vue'],
    [server + '/controller.ts', 'controller.ts'],
  ].map(([file, template]) => {
    const source = read('scripts/create-templates/' + template + '.tpl');
    if (!source.trim()) throw new Error('模板为空 ' + template);
    return { file, after: source.replaceAll('__name__', name).replaceAll('__Entity__', entity) };
  });
  const route = [
    '  {',
    "    path: '" + url + "',",
    "    name: '" + component + "',",
    "    meta: { title: '" + entity + "管理', auth: true, cache: true },",
    "    component: () => import('@/views" + url + "/index.vue')",
    '  },',
  ].join('\n');
  const item = "  { title: '" + entity + "管理', url: '" + url + "', icon: 'Document' },";
  files.push(
    insert(routes, /^export const routes\s*=\s*\[[ \t]*$/gm, route, url, component),
    insert(menu, /^export const menu\s*:\s*Array<MenuItem>\s*=\s*\[[ \t]*$/gm, item, url, component),
  );
  return { dirs: [server, ...(business ? [] : [views]), client], files };
}

function create(name) {
  validate(name);
  const stage = path.join(root, '.create.lock');
  fs.mkdirSync(stage);
  const undo = [];
  try {
    const { dirs, files } = plan(name);
    for (const [i, change] of files.entries()) {
      change.temp = path.join(stage, String(i));
      fs.writeFileSync(change.temp, change.after, { flag: 'wx' });
    }
    for (const dir of dirs) {
      const dest = path.join(root, dir);
      inspect(dir);
      fs.mkdirSync(dest);
      undo.push(() => fs.rmdirSync(dest));
    }
    for (const { file, temp, before, after } of files) {
      const dest = path.join(root, file);
      if (before === undefined) {
        inspect(file);
        fs.copyFileSync(temp, dest, fs.constants.COPYFILE_EXCL);
      } else {
        if (read(file) !== before) throw new Error('生成期间文件已修改 ' + file);
        fs.renameSync(temp, dest);
      }
      undo.push(() => {
        if (read(file) !== after) throw new Error('保留并发修改 ' + file);
        if (before === undefined) fs.unlinkSync(dest);
        else {
          fs.writeFileSync(temp, before, { flag: 'wx' });
          fs.renameSync(temp, dest);
        }
      });
    }
  } catch (error) {
    for (const revert of undo.reverse()) {
      try { revert(); } catch (failure) { console.error('回滚失败', failure.message); }
    }
    throw error;
  } finally {
    for (const file of fs.readdirSync(stage)) fs.unlinkSync(path.join(stage, file));
    fs.rmdirSync(stage);
  }
}

if (require.main === module) {
  try {
    if (process.argv.length !== 3) throw new Error('用法：npm run create product');
    create(process.argv[2]);
    console.log('已生成模块 ' + process.argv[2] + '，页面 /business/' + process.argv[2]);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { create };
