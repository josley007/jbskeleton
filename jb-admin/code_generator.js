// eslint-disable-next-line no-undef
const args = process.argv.slice(2);

const acceptArgs = ['name', 'n', 'desc', 'd', 'filename', 'f', 'output', 'o', 'parent', 'p', 'mode', 'agent'];
const argMap = {
  mode: 'mode',
  agent: 'agent',
  name: 'modelName',
  n: 'modelName',
  desc: 'desc',
  d: 'desc',
  filename: 'filename',
  f: 'filename',
  output: 'output',
  o: 'output',
  parent: 'parent',
  p: 'parent',
};
const argObj = {};
args.forEach((arg) => {
  console.log(arg);
  const separator = arg.indexOf('=');
  const key = arg.slice(0, separator);
  if (separator >= 0 && acceptArgs.includes(key)) {
    argObj[argMap[key]] = arg.slice(separator + 1);
  }
});
const modelName = argObj.modelName || '';
const desc = argObj.desc || modelName;
const filename = argObj.filename || modelName;
const output = argObj.output || './src/views';
const parent = argObj.parent || '';

if (!modelName) {
  throw new Error('请输入模型名称');
}
const summary = argObj.agent === 'summary';
if (argObj.agent && !summary) throw new Error('agent 须为 summary');
const fullPage = argObj.mode === 'page';
if (argObj.mode && !['drawer', 'page'].includes(argObj.mode)) throw new Error('mode 须为 drawer 或 page');
for (const part of [modelName, filename, ...(parent ? [parent] : [])]) {
  if (!/^[\p{L}\p{N}_.-]+$/u.test(part) || part === '.' || part === '..') {
    throw new Error('模块名称和目录须为有效的单段名称');
  }
}
const prefix = firstUpperCase(modelName);
const caption = JSON.stringify(desc).replace(/</g, '\\u003c');
const routePath = '/' + [parent, filename].filter(Boolean).join('/');

const file_list = `<template>
  <JbPage :title="title">
    <fs-crud ref="crudRef" v-bind="crudBinding" :table="table">
      <template #cell_title="{ row }">
        <router-link v-if="router.hasRoute('${prefix}View')" :to="{ name: '${prefix}View', params: { id: row._id } }">{{ row.title }}</router-link>
        <span v-else>{{ row.title }}</span>
        <small v-if="row.desc" class="record-excerpt">{{ row.desc }}</small>
      </template>
    </fs-crud>
  </JbPage>
</template>

<script setup lang="ts">
import { computed, onActivated, onMounted } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { useRouter } from 'vue-router'
import { useFs } from '@fast-crud/fast-crud'
import JbPage from '@/components/JbPage.vue'
import createCrudOptions from './crud'

defineOptions({ name: '${firstUpperCase(modelName)}List' })
const title = ${JSON.stringify(desc).replace(/</g, '\\u003c')}
const router = useRouter()
const context = { router }
const { crudRef, crudBinding, crudExpose } = useFs({ createCrudOptions, context })
const compact = useMediaQuery('(max-width: 760px)')
const table = computed(() => {
  const config = crudBinding.value.table
  if (!compact.value || !config?.columns) return config
  const { createdBy, updatedAt, ...columns } = config.columns
  return { ...config, columns }
})
let mounted = false
onMounted(async () => { await crudExpose.doRefresh(); mounted = true })
onActivated(() => { if (mounted) crudExpose.doRefresh() })
</script>
`;
const file_crud = `import type { CreateCrudOptionsProps, CreateCrudOptionsRet } from '@fast-crud/fast-crud'
import { modelRequests } from '@/plugin/request/crud'

export default function ({ context }: CreateCrudOptionsProps): CreateCrudOptionsRet {
  return {
    crudOptions: {
      request: modelRequests('${modelName}'),
      actionbar: {
        buttons: {
          add: { show: true${fullPage ? ", click: () => context.router.push({ name: '" + prefix + "Create' })" : ''} }
        }
      },
      rowHandle: {
        buttons: {
          edit: { link: true, show: true${fullPage ? ", click: ({ row }) => context.router.push({ name: '" + prefix + "Edit', params: { id: row._id } })" : ''} },
          remove: { link: true, show: true },
          customView: {
            link: true,
            type: 'primary',
            size: 'small',
            show: context.router.hasRoute('${firstUpperCase(modelName)}View'),
            text: '查看',
            click: ({ row }) => {
              context.router.push({ name: '${firstUpperCase(modelName)}View', params: { id: row._id } })
            }
          },

        }
      },
      columns: {
        title: {
          title: '标题', type: 'text', search: { show: true },
          column: { order: 0, minWidth: 180 },
          form: { rules: [{ required: true, message: '请填写标题' }] }
        },
        desc: {
          title: '正文', type: 'textarea', column: { show: false },
          form: { col: { span: 24 } }
        },
        id: { column: { show: false }, search: { show: false } },
        createdAt: {
          column: {
            show: false
          }
        },
        updatedAt: {
          column: {
            show: true
          }
        },
        createdBy: {
          column: {
            show: true
          }
        },
        updatedBy: {
          column: {
            show: false
          }
        },
      }
    }
  }
}
`;
const file_detail = `<template>
  <JbRecordDetail model="${modelName}" :id="id" :heading="heading" list-route="${prefix}List" :fields="fields">${fullPage || summary ? `
    <template #actions${summary ? '="{ record }"' : ''}>${summary ? `
      <JbAgentSummary :title="String(record.title || '')" :text="String(record.desc || '')" />` : ''}${fullPage ? `
      <el-button type="primary" @click="$router.push({ name: '${prefix}Edit', params: { id } })">编辑</el-button>` : ''}
    </template>` : ''}
  </JbRecordDetail>
</template>

<script setup lang="ts">
import JbRecordDetail from '@/components/JbRecordDetail.vue'${summary ? "\nimport JbAgentSummary from '@/components/record/JbAgentSummary.vue'" : ''}
defineProps<{ id: string }>()
const heading = ${JSON.stringify(desc + '详情').replace(/</g, '\\u003c')}
import { fields } from './fields'
</script>
`;

const file_fields = `import type { RecordField } from '@/components/record/fields'

export const fields: RecordField[] = [
  { key: 'title', label: '标题', required: true },
  { key: 'desc', label: '正文', kind: 'textarea' },${fullPage ? "\n  { key: 'attachments', label: '附件', kind: 'attachments' }" : ""}
]
`;
const file_editor = `<template>
  <JbRecordEditor model="${modelName}" :id="id" :heading="(id ? '编辑' : '新建') + title"
    list-route="${prefix}List" detail-route="${prefix}View" :fields="fields" />
</template>

<script setup lang="ts">
import JbRecordEditor from '@/components/record/JbRecordEditor.vue'
import { fields } from './fields'
defineProps<{ id?: string }>()
const title = ${caption}
</script>
`;
const file_routes = `import type { RouteRecordRaw } from 'vue-router'

const title = ${caption}
export const routes: RouteRecordRaw[] = [
  { path: '${routePath}', name: '${prefix}List', meta: { auth: true, cache: true, title }, component: () => import('./${prefix}List.vue') },${fullPage ? `
  { path: '${routePath}/new', name: '${prefix}Create', meta: { auth: true, title: '新建' + title }, component: () => import('./${prefix}Editor.vue') },
  { path: '${routePath}/:id/edit', name: '${prefix}Edit', props: true, meta: { auth: true, title: '编辑' + title }, component: () => import('./${prefix}Editor.vue') },` : ''}
  { path: '${routePath}/:id', name: '${prefix}View', props: true, meta: { auth: true, title: title + '详情' }, component: () => import('./${prefix}View.vue') }
]
`;

// eslint-disable-next-line no-undef
const fs = require('fs');

const path = require('node:path');
const dir = path.join(output, parent, filename);
fs.mkdirSync(path.dirname(dir), { recursive: true });
try {
  fs.mkdirSync(dir);
} catch (error) {
  if (error.code === 'EEXIST') throw new Error('文件夹已存在');
  throw error;
}
function firstUpperCase(str) {
  return str.replace(/^\S/, (s) => s.toUpperCase());
}
fs.writeFileSync(`${dir}/${firstUpperCase(modelName)}List.vue`, file_list);
fs.writeFileSync(`${dir}/crud.ts`, file_crud);
fs.writeFileSync(`${dir}/fields.ts`, file_fields);
fs.writeFileSync(`${dir}/routes.ts`, file_routes);
if (fullPage) fs.writeFileSync(`${dir}/${prefix}Editor.vue`, file_editor);
fs.writeFileSync(`${dir}/${firstUpperCase(modelName)}View.vue`, file_detail);
