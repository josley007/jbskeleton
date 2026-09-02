<template>
  <div class="view form-view">
    <div class="card">
      <!-- Header -->
      <div class="header">
        <div class="left">
          <div class="title">
            <el-tag type="info" effect="plain">表单</el-tag>
            <el-input
              v-model="baseInfo.title"
              size="small"
              class="title-input"
              placeholder="表单标题"
            />
            <el-tag v-if="baseInfo.version !== undefined" class="ml8" type="success"
              >v{{ baseInfo.version }}</el-tag
            >
            <el-tag v-if="baseInfo.id" class="ml8" type="warning"
              >#{{ baseInfo.id }}</el-tag
            >
          </div>
          <div class="meta">
            <span>创建于：{{ formatTime(baseInfo.createdAt) }}</span>
            <span class="dot">•</span>
            <span>更新于：{{ formatTime(baseInfo.updatedAt) }}</span>
            <span v-if="baseInfo.updatedBy?.username" class="dot">•</span>
            <span v-if="baseInfo.updatedBy?.username"
              >更新人：{{ baseInfo.updatedBy.username }}</span
            >
          </div>
        </div>
        <div class="right">
          <el-input-number
            v-model="editVersion"
            :min="1"
            :step="1"
            size="small"
            class="mr8"
          />
          <el-button type="primary" :loading="saving" @click="handleSave">保存</el-button>
        </div>
      </div>

      <!-- Tabs -->
      <el-card shadow="never" class="mt12">
        <el-tabs v-model="activeTab">
          <el-tab-pane label="表单设计" name="form">
            <div class="form-designer">
              <div class="toolbar">
                <div class="grow"></div>
                <el-button size="small" @click="importJson">导入 JSON</el-button>
                <el-button size="small" @click="exportJson">导出 JSON</el-button>
                <el-button size="small" type="primary" @click="toggleFieldsPanel">
                  <el-icon><Setting /></el-icon>
                  字段管理
                </el-button>
              </div>
              <div class="visual-editor">
                <div
                  class="ve-toolbar"
                  style="display: flex; align-items: center; gap: 8px"
                >
                  <div class="grow"></div>
                </div>
                <div class="excel-embed">
                  <JbExcel
                    ref="jbExcelRef"
                    v-model="excelTable"
                    :dict-prop="excelDict"
                    :orientation-prop="'portrait'"
                    :fields="fieldsModel"
                    :permission-groups="permissionGroups"
                    @update:fields="handleFieldsUpdate"
                  />
                </div>

                <!-- 右侧快速预览（简化版） -->
              </div>
            </div>
          </el-tab-pane>
          <el-tab-pane label="字段管理" name="fields">
            <div class="fields-manager">
              <div class="toolbar">
                <el-button size="small" type="primary" @click="addField"
                  >新增字段</el-button
                >
                <el-button size="small" @click="exportFields">导出字段</el-button>
                <el-button size="small" @click="importFields">导入字段</el-button>
              </div>
              <!-- 调试信息 -->
              <div
                style="
                  margin-bottom: 12px;
                  padding: 8px;
                  background: #f5f5f5;
                  border-radius: 4px;
                "
              >
                <strong>调试信息:</strong> 字段数量: {{ fieldsModel.length }}
                <el-button
                  size="small"
                  @click="console.log('Fields data:', fieldsModel)"
                  style="margin-left: 12px"
                  >打印字段数据</el-button
                >
              </div>
              <el-table :data="fieldsModel" border stripe size="small" class="mt8">
                <el-table-column type="index" label="#" width="50" align="center" />
                <el-table-column label="字段ID" width="150">
                  <template #default="{ row }">
                    <el-input
                      v-model="row.id"
                      size="small"
                      placeholder="字段ID"
                      :disabled="!row.isNew"
                    />
                  </template>
                </el-table-column>
                <el-table-column label="字段名称" width="150">
                  <template #default="{ row }">
                    <el-input v-model="row.name" size="small" placeholder="字段名称" />
                  </template>
                </el-table-column>
                <el-table-column label="字段类型" width="120" align="center">
                  <template #default="{ row }">
                    <el-select v-model="row.type" size="small" placeholder="字段类型">
                      <el-option label="文本" value="string" />
                      <el-option label="数字" value="number" />
                      <el-option label="日期" value="date" />
                      <el-option label="数组" value="array" />
                    </el-select>
                  </template>
                </el-table-column>
                <el-table-column label="是否必填" width="100" align="center">
                  <template #default="{ row }">
                    <el-checkbox v-model="row.required" />
                  </template>
                </el-table-column>
                <el-table-column label="默认值" width="120">
                  <template #default="{ row }">
                    <el-input
                      v-model="row.defaultValue"
                      size="small"
                      placeholder="默认值"
                    />
                  </template>
                </el-table-column>
                <el-table-column label="备注" min-width="200">
                  <template #default="{ row }">
                    <el-input
                      v-model="row.description"
                      size="small"
                      placeholder="字段备注说明"
                    />
                  </template>
                </el-table-column>
                <el-table-column label="操作" width="120" align="center">
                  <template #default="{ $index }">
                    <el-button
                      size="small"
                      type="danger"
                      text
                      @click="removeField($index)"
                      >删除</el-button
                    >
                  </template>
                </el-table-column>
              </el-table>
            </div>
          </el-tab-pane>
          <el-tab-pane :label="`版本记录`" name="versions">
            <el-table :data="versionList" border stripe size="small">
              <el-table-column prop="version" label="版本" width="90" align="center" />
              <el-table-column label="更新时间" width="180">
                <template #default="{ row }">{{ formatTime(row.updatedAt) }}</template>
              </el-table-column>
              <el-table-column label="更新人" min-width="140">
                <template #default="{ row }">{{
                  row.updatedBy?.username || "-"
                }}</template>
              </el-table-column>
              <el-table-column prop="isLatest" label="最新" width="80" align="center">
                <template #default="{ row }">
                  <el-tag v-if="row.isLatest" size="small" type="success">是</el-tag>
                  <span v-else>否</span>
                </template>
              </el-table-column>
              <el-table-column label="操作" width="160" align="center">
                <template #default="{ row }">
                  <el-button
                    size="small"
                    text
                    type="primary"
                    @click="openVersion(row._id)"
                    >查看</el-button
                  >
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>
        </el-tabs>
      </el-card>

      <!-- 字段管理浮窗 -->
      <div
        v-if="showFieldsPanel"
        class="fields-floating-panel"
        :class="{ minimized: isMinimized }"
        :style="{
          left: panelPosition.x + 'px',
          top: panelPosition.y + 'px',
          width: panelSize.width + 'px',
        }"
      >
        <div class="panel-header" @mousedown="startDrag">
          <div class="panel-title">
            <el-icon><Setting /></el-icon>
            <span>字段管理</span>
            <el-tag size="small" type="info" class="ml8">{{ fieldsModel.length }}</el-tag>
          </div>
          <div class="panel-actions">
            <el-button
              size="small"
              text
              @click="toggleMinimize"
              :title="isMinimized ? '展开' : '收起'"
            >
              <el-icon v-if="isMinimized"><Expand /></el-icon>
              <el-icon v-else><Fold /></el-icon>
            </el-button>
            <el-button size="small" text @click="closeFieldsPanel" title="关闭">
              <el-icon><Close /></el-icon>
            </el-button>
          </div>
        </div>
        <div class="panel-content">
          <div v-show="!isMinimized" class="panel-toolbar">
            <el-button size="small" type="primary" @click="addField">
              <el-icon><Plus /></el-icon>
              新增字段
            </el-button>
            <el-button size="small" @click="exportFields">
              <el-icon><Download /></el-icon>
              导出
            </el-button>
            <el-button size="small" @click="importFields">
              <el-icon><Upload /></el-icon>
              导入
            </el-button>
          </div>
          <div v-show="!isMinimized" class="debug-info">
            <strong>字段数量:</strong> {{ fieldsModel.length }}
            <span class="ml16 text-muted"
              >(系统字段: {{ fieldsModel.filter((f) => f.isSystem).length }})</span
            >
          </div>
          <div class="fields-table-container">
            <!-- 根据收起状态显示不同的表格 -->
            <el-table :data="fieldsModel" border stripe size="small" max-height="350">
              <el-table-column type="index" label="#" width="50" align="center" />

              <!-- 展开状态：显示所有列 -->
              <template v-if="!isMinimized">
                <el-table-column label="字段ID" width="120">
                  <template #default="{ row, $index }">
                    <el-input
                      v-model="row.id"
                      size="small"
                      placeholder="字段ID"
                      :disabled="row.isSystem"
                      @input="row.idError = null"
                      @blur="validateFieldOnBlur(row, $index)"
                      :class="{ 'is-error': row.idError }"
                    />
                  </template>
                </el-table-column>
                <el-table-column label="字段名称" width="120">
                  <template #default="{ row, $index }">
                    <div class="field-name-cell">
                      <el-input
                        v-model="row.name"
                        size="small"
                        placeholder="字段名称"
                        :disabled="row.isSystem"
                        @input="row.nameError = null"
                        @blur="validateFieldNameOnBlur(row, $index)"
                        :class="{ 'is-error': row.nameError }"
                      />
                      <el-tag
                        v-if="row.isSystem"
                        size="mini"
                        type="info"
                        class="system-tag"
                        >系统</el-tag
                      >
                    </div>
                  </template>
                </el-table-column>
                <el-table-column label="类型" width="100" align="center">
                  <template #default="{ row }">
                    <el-select
                      v-model="row.type"
                      size="small"
                      @change="handleFieldTypeChange(row)"
                    >
                      <el-option label="文本" value="string" />
                      <el-option label="数字" value="number" />
                      <el-option label="日期" value="date" />
                      <el-option label="数组" value="array" />
                    </el-select>
                  </template>
                </el-table-column>
                <el-table-column label="必填" width="60" align="center">
                  <template #default="{ row }">
                    <el-checkbox v-model="row.required" />
                  </template>
                </el-table-column>
                <el-table-column label="默认值" width="100">
                  <template #default="{ row }">
                    <el-input v-model="row.defaultValue" size="small" />
                  </template>
                </el-table-column>
                <el-table-column label="备注" min-width="120">
                  <template #default="{ row }">
                    <el-input v-model="row.description" size="small" />
                  </template>
                </el-table-column>
                <!-- <el-table-column label="权限组" width="120">
                <template #default="{ row }">
                  <el-select
                    v-if="isFormFieldType(row.type)"
                    v-model="row.permissionGroup"
                    size="small"
                    placeholder="选择权限组"
                    multiple
                    clearable
                    filterable
                    :loading="permissionGroupsLoading"
                    :disabled="row.isSystem"
                    @change="handleFieldPermissionGroupChange(row)"
                  >
                    <el-option
                      v-for="group in permissionGroups"
                      :key="group._id"
                      :label="group.title"
                      :value="group._id"
                    />
                  </el-select>
                  <span v-else class="text-muted">-</span>
                </template>
              </el-table-column> -->
              </template>

              <!-- 收起状态：只显示字段名和类型 -->
              <template v-else>
                <el-table-column label="字段名称" min-width="120">
                  <template #default="{ row }">
                    <div class="field-name-cell">
                      <span :title="row.name">{{ row.name || "-" }}</span>
                      <el-tag
                        v-if="row.isSystem"
                        size="mini"
                        type="info"
                        class="system-tag"
                        >系统</el-tag
                      >
                    </div>
                  </template>
                </el-table-column>
                <el-table-column label="类型" width="100" align="center">
                  <template #default="{ row }">
                    <el-tag size="small" :type="getFieldTypeColor(row.type)">
                      {{ getFieldTypeLabel(row.type) }}
                    </el-tag>
                  </template>
                </el-table-column>
              </template>

              <!-- 操作列始终显示 -->
              <el-table-column label="操作" width="80" align="center">
                <template #default="{ $index, row }">
                  <el-button
                    size="small"
                    type="danger"
                    text
                    @click="removeField($index)"
                    :disabled="row.isSystem"
                    :title="row.isSystem ? '系统字段不能删除' : '删除字段'"
                  >
                    <el-icon><Delete /></el-icon>
                  </el-button>
                </template>
              </el-table-column>
            </el-table>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import request, { baseEdit } from "@/plugin/request";
import { usePageStore } from "@/stores/page";
import dayjs from "dayjs";
import { useRouter } from "vue-router";
import { ElMessage } from "element-plus";
import {
  Setting,
  Expand,
  Fold,
  Close,
  Plus,
  Download,
  Upload,
  Delete,
} from "@element-plus/icons-vue";
import JbExcel from "@/components/JbExcel/JbExcel.vue";

const pageStore = usePageStore();
const router = useRouter();

const props = defineProps<{ id: string }>();

type AnyObj = Record<string, any>;

const raw = ref<AnyObj>({});
const baseInfo = ref<AnyObj>({});
const formModel = ref<any[][]>([]);
const fieldsModel = ref<any[]>([]);
const versionList = ref<any[]>([]);
const loading = ref(false);
const saving = ref(false);
const activeTab = ref("form");
const editVersion = ref<number>(1);
const originalVersion = ref<number>(1);
const excelDict = ref<any[]>([]);
const excelTable = ref<any[] | undefined>(undefined);
const jbExcelRef = ref();

// 权限组相关状态
const permissionGroups = ref<any[]>([]);
const permissionGroupsLoading = ref(false);

// 浮窗相关状态
const showFieldsPanel = ref(false);
const isMinimized = ref(false);
const panelPosition = ref({ x: 100, y: 100 });
const panelSize = ref({ width: 800, height: 500 }); // 增加默认高度
const isDragging = ref(false);
const dragOffset = ref({ x: 0, y: 0 });

// 登录弹框相关状态
const dialogFormVisible = ref(false);

// 默认任务字段定义
const defaultTaskFields = [
  {
    id: "ticketId",
    name: "工单号",
    type: "string",
    required: true,
    defaultValue: "",
    description: "任务工单号",
    permissionGroup: [],
    isSystem: true,
    isNew: false,
  },
  {
    id: "uuid",
    name: "检验单号",
    type: "string",
    required: true,
    defaultValue: "",
    description: "检验单号",
    permissionGroup: [], // 改为数组支持多选
    isSystem: true,
    isNew: false,
  },
  {
    id: "createdAt",
    name: "任务创建时间",
    type: "date",
    required: true,
    defaultValue: "",
    description: "任务创建的时间戳",
    permissionGroup: [], // 改为数组支持多选
    isSystem: true,
    isNew: false,
  },
  {
    id: "updatedAt",
    name: "任务更新时间",
    type: "date",
    required: true,
    defaultValue: "",
    description: "任务更新的时间戳",
    permissionGroup: [], // 改为数组支持多选
    isSystem: true,
    isNew: false,
  },
  {
    id: "createdAt",
    name: "任务创建时间",
    type: "date",
    required: true,
    defaultValue: "",
    description: "任务创建的时间戳",
    permissionGroup: [], // 改为数组支持多选
    isSystem: true,
    isNew: false,
  },
  {
    id: "materialId",
    name: "料号",
    type: "string",
    required: true,
    defaultValue: "",
    description: "物料的唯一标识符",
    permissionGroup: [], // 改为数组支持多选
    isSystem: true,
    isNew: false,
  },
  {
    id: "sn",
    name: "序列号",
    type: "string",
    required: true,
    defaultValue: "",
    description: "序列号SN",
    permissionGroup: [], // 改为数组支持多选
    isSystem: true,
    isNew: false,
  },
  {
    id: "qc_wp_code",
    name: "工站",
    type: "string",
    required: true,
    defaultValue: "",
    description: "工站",
    permissionGroup: [], // 改为数组支持多选
    isSystem: true,
    isNew: false,
  },
];

function formatTime(t?: string | number | Date) {
  if (!t) return "-";
  return dayjs(t).format("YYYY-MM-DD HH:mm");
}

// 获取权限组数据
async function getPermissionGroups() {
  try {
    permissionGroupsLoading.value = true;
    // 「权限组」是上个项目的功能，本脚手架没有 group 模块，原来这里每次进页面都 404。
    // 需要的话照 koa-server-module skill 建一个 group 模块，再把请求加回来。
    permissionGroups.value = [];
  } catch (error) {
    console.error("Failed to load permission groups:", error);
    permissionGroups.value = [];
  } finally {
    permissionGroupsLoading.value = false;
  }
}

async function getData() {
  loading.value = true;
  // 初始化数据
  formModel.value = [];
  fieldsModel.value = []; // 确保字段数据被初始化为空数组
  versionList.value = [];

  // 获取权限组数据
  await getPermissionGroups();
  try {
    const res: any = await request({ url: "/form/" + props.id, method: "get" });
    raw.value = res || {};
    baseInfo.value = (res?.data || {}) as AnyObj;
    const fm = baseInfo.value.form;
    formModel.value = Array.isArray(fm) ? (fm as any[][]) : [];

    console.log("Loading fields data:", baseInfo.value.fields);
    fieldsModel.value = ((baseInfo.value.fields || []) as any[]).map((it: any) => ({
      ...it,
      permissionGroup: it.permissionGroup || "",
      isNew: false,
    }));

    // 自动合并系统任务字段
    mergeSystemTaskFields();

    // 同步字段权限组到单元格
    syncFieldPermissionGroupsToCells();

    console.log("Fields model after loading:", fieldsModel.value);
    versionList.value = (res?.versionList || []) as any[];
    editVersion.value = baseInfo.value.version || 1;
    originalVersion.value = editVersion.value;
    excelTable.value = formModel.value;
    excelDict.value = [];
    const pageTitle = `${baseInfo.value.title || "表单"} v${baseInfo.value.version || 1}`;
    pageStore.setTitle({ title: pageTitle });
  } catch (error) {
    console.error("Failed to load form data:", error);
    // 即使加载失败，也要确保基础数据结构存在
    baseInfo.value = {};
    formModel.value = [];
    fieldsModel.value = [];
    versionList.value = [];
    editVersion.value = 1;
    originalVersion.value = 1;
    excelTable.value = [];
    excelDict.value = [];

    // 即使加载失败，也要添加系统任务字段
    mergeSystemTaskFields();

    pageStore.setTitle({ title: "表单加载失败" });
  } finally {
    loading.value = false;
  }
}

function safeStringify(o: any) {
  try {
    return JSON.stringify(o ?? {}, null, 2);
  } catch (e) {
    return "{}";
  }
}

function exportJson() {
  const jsonString = safeStringify(formModel.value);
  const blob = new Blob([jsonString], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `form-${baseInfo.value.title || "untitled"}-${
    baseInfo.value.version || 1
  }.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  ElMessage.success("JSON 文件已导出");
}

function importJson() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json";
  input.onchange = (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const jsonData = JSON.parse(e.target?.result as string);
          formModel.value = jsonData;
          excelTable.value = jsonData;
          ElMessage.success("JSON 文件已导入");
        } catch (error) {
          ElMessage.error("JSON 文件格式错误");
        }
      };
      reader.readAsText(file);
    }
  };
  input.click();
}
// 字段管理相关方法
function generateUniqueFieldId(): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substr(2, 5);
  return `field_${timestamp}_${random}`;
}

// 检查字段ID是否重复
function isFieldIdDuplicate(fieldId: string, excludeIndex?: number): boolean {
  return fieldsModel.value.some((field, index) => {
    if (excludeIndex !== undefined && index === excludeIndex) {
      return false;
    }
    return field.id === fieldId;
  });
}

// 验证字段ID
function validateFieldId(
  fieldId: string,
  fieldIndex?: number
): { valid: boolean; message?: string } {
  if (!fieldId || fieldId.trim() === "") {
    return { valid: false, message: "字段ID不能为空" };
  }

  if (isFieldIdDuplicate(fieldId, fieldIndex)) {
    return { valid: false, message: "字段ID已存在，请使用唯一的ID" };
  }

  // 检查ID格式（只允许字母、数字、下划线）
  const idPattern = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
  if (!idPattern.test(fieldId)) {
    return {
      valid: false,
      message: "字段ID只能包含字母、数字和下划线，且不能以数字开头",
    };
  }

  return { valid: true };
}

// 检查字段名称是否重复
function isFieldNameDuplicate(fieldName: string, excludeIndex?: number): boolean {
  if (!fieldName || fieldName.trim() === "") {
    return false; // 空名称不认为是重复
  }
  return fieldsModel.value.some((field, index) => {
    if (excludeIndex !== undefined && index === excludeIndex) {
      return false;
    }
    return field.name && field.name.trim() === fieldName.trim();
  });
}

// 验证字段名称
function validateFieldName(
  fieldName: string,
  fieldIndex?: number
): { valid: boolean; message?: string } {
  if (!fieldName || fieldName.trim() === "") {
    return { valid: false, message: "字段名称不能为空" };
  }

  if (isFieldNameDuplicate(fieldName, fieldIndex)) {
    return { valid: false, message: "字段名称已存在，请使用唯一的名称" };
  }

  return { valid: true };
}

// 字段ID失去焦点时验证
function validateFieldOnBlur(field: any, index: number) {
  const validation = validateFieldId(field.id, index);
  if (!validation.valid) {
    field.idError = validation.message;
    ElMessage.warning(validation.message);
  } else {
    field.idError = null;
  }
}

// 字段名称失去焦点时验证
function validateFieldNameOnBlur(field: any, index: number) {
  const validation = validateFieldName(field.name, index);
  if (!validation.valid) {
    field.nameError = validation.message;
    ElMessage.warning(validation.message);
  } else {
    field.nameError = null;
  }
}

function addField() {
  const newField = {
    id: generateUniqueFieldId(),
    name: "",
    type: "string",
    required: false,
    defaultValue: "",
    description: "",
    permissionGroup: isFormFieldType("string") ? [] : undefined, // 只在表单字段类型时设置权限组为数组
    isNew: true,
  };
  fieldsModel.value.unshift(newField);
}

// 自动合并系统任务字段到字段列表
function mergeSystemTaskFields() {
  // 检查是否已经存在系统字段，避免重复添加
  const existingSystemFields = fieldsModel.value.filter((field) => field.isSystem);
  const existingSystemFieldIds = existingSystemFields.map((field) => field.id);

  // 过滤出未添加的系统字段
  const fieldsToAdd = defaultTaskFields.filter(
    (field) => !existingSystemFieldIds.includes(field.id)
  );

  if (fieldsToAdd.length > 0) {
    // 添加新字段到字段列表
    fieldsToAdd.forEach((field) => {
      fieldsModel.value.push({ ...field });
    });
    console.log(
      `自动添加了 ${fieldsToAdd.length} 个系统任务字段:`,
      fieldsToAdd.map((f) => f.name)
    );
  }
}

function removeField(index: number) {
  fieldsModel.value.splice(index, 1);
}

function exportFields() {
  const fieldsData = fieldsModel.value.map((field) => ({
    ...field,
    isNew: undefined, // 导出时移除临时属性
  }));
  const jsonString = safeStringify(fieldsData);
  const blob = new Blob([jsonString], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `fields-${baseInfo.value.title || "untitled"}-${
    baseInfo.value.version || 1
  }.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  ElMessage.success("字段配置已导出");
}

function importFields() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json";
  input.onchange = (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const fieldsData = JSON.parse(e.target?.result as string);
          if (Array.isArray(fieldsData)) {
            fieldsModel.value = fieldsData.map((field) => ({
              ...field,
              isNew: false, // 导入的字段标记为非新建
            }));
            // 同步导入字段的权限组到单元格
            syncFieldPermissionGroupsToCells();
            ElMessage.success("字段配置已导入");
          } else {
            ElMessage.error("字段配置文件格式错误");
          }
        } catch (error) {
          ElMessage.error("字段配置文件格式错误");
        }
      };
      reader.readAsText(file);
    }
  };
  input.click();
}

function applyAttr(row: any) {
  try {
    const obj = JSON.parse(row._attrText || "{}");
    row.attributes = obj;
  } catch (e) {
    ElMessage.error("属性 JSON 非法");
  }
}

// 处理JbExcel组件的字段更新事件
function handleFieldsUpdate(updatedFields: any[]) {
  console.log("Fields updated from JbExcel:", updatedFields);
  fieldsModel.value = [...updatedFields];
  ElMessage.info(`字段已更新，共 ${updatedFields.length} 个字段`);
}

async function handleSave() {
  // Show login dialog before saving
  dialogFormVisible.value = true;
}

async function performSave(username: string, password: string) {
  if (!baseInfo.value?._id) return;
  saving.value = true;
  try {
    let latestExcelData = excelTable.value;
    if (jbExcelRef.value && typeof jbExcelRef.value.getCurrentTableData === "function") {
      latestExcelData = jbExcelRef.value.getCurrentTableData();
      console.log(latestExcelData);
      excelTable.value = latestExcelData;
    }
    const payload = {
      _id: baseInfo.value._id,
      form: latestExcelData,
      fields: fieldsModel.value.map(({ isNew, ...rest }) => rest),
      version: editVersion.value,
      changes: [],
    };
    console.log("Saving fields data:", payload.fields);
    const ret: any = await baseEdit("form", payload as any);
    ElMessage.success("已保存");
    const newId = (ret && ret._id) || baseInfo.value._id;
    if (newId !== baseInfo.value._id) {
      router.push({ name: "InspectionFormsView", params: { id: newId } });
    } else {
      await getData();
    }
  } catch (error) {
    console.error("Failed to save form data:", error);
    ElMessage.error("保存失败，请重试");
  } finally {
    saving.value = false;
  }
}

const submitDialogFormData = async (e: any) => {
  // Close the dialog
  dialogFormVisible.value = false;
  // Proceed with saving
  await performSave(e.username, e.password);
};

// 处理字段权限组变化，同步更新相关单元格的权限组
function handleFieldPermissionGroupChange(field: any) {
  // 只在表单字段类型时才同步到单元格
  if (!isFormFieldType(field.type)) return;

  if (!jbExcelRef.value || !field.id) return;

  // 获取当前表格数据
  const currentTableData = jbExcelRef.value.getCurrentTableData();
  if (!currentTableData || !Array.isArray(currentTableData)) return;

  let hasChanges = false;

  // 遍历所有单元格，找到与该字段相关的单元格并更新权限组
  for (let rowIndex = 0; rowIndex < currentTableData.length; rowIndex++) {
    const row = currentTableData[rowIndex];
    if (!Array.isArray(row)) continue;

    for (let colIndex = 0; colIndex < row.length; colIndex++) {
      const cell = row[colIndex];
      if (cell && typeof cell === "object" && cell.id === field.id) {
        // 找到匹配的单元格，更新权限组（数组比较）
        const currentGroups = Array.isArray(cell.permissionGroup)
          ? cell.permissionGroup
          : [];
        const newGroups = Array.isArray(field.permissionGroup)
          ? field.permissionGroup
          : [];

        if (JSON.stringify(currentGroups.sort()) !== JSON.stringify(newGroups.sort())) {
          cell.permissionGroup = [...newGroups];
          hasChanges = true;
        }
      }
    }
  }

  // 如果有变化，更新表格数据
  if (hasChanges) {
    excelTable.value = [...currentTableData];
    console.log(
      `已同步更新字段 ${field.name} (${field.id}) 的权限组到相关单元格:`,
      field.permissionGroup
    );
  }
}

// 处理字段类型变化，自动管理权限组
function handleFieldTypeChange(field: any) {
  // 如果字段类型变为非表单类型，清空权限组
  if (!isFormFieldType(field.type)) {
    field.permissionGroup = undefined;
  } else if (!field.permissionGroup || !Array.isArray(field.permissionGroup)) {
    // 如果字段类型变为表单类型且权限组为空或不是数组，设置为空数组
    field.permissionGroup = [];
  }

  // 同步到单元格
  handleFieldPermissionGroupChange(field);
}

// 同步所有字段的权限组到单元格
function syncFieldPermissionGroupsToCells() {
  if (!jbExcelRef.value) return;

  // 获取当前表格数据
  const currentTableData = jbExcelRef.value.getCurrentTableData();
  if (!currentTableData || !Array.isArray(currentTableData)) return;

  let hasChanges = false;

  // 遍历所有单元格，根据字段ID同步权限组
  for (let rowIndex = 0; rowIndex < currentTableData.length; rowIndex++) {
    const row = currentTableData[rowIndex];
    if (!Array.isArray(row)) continue;

    for (let colIndex = 0; colIndex < row.length; colIndex++) {
      const cell = row[colIndex];
      if (cell && typeof cell === "object" && cell.id) {
        // 找到对应的字段
        const field = fieldsModel.value.find((f) => f.id === cell.id);
        if (field && isFormFieldType(field.type)) {
          // 处理权限组同步（数组比较）
          const fieldGroups = Array.isArray(field.permissionGroup)
            ? field.permissionGroup
            : [];
          const cellGroups = Array.isArray(cell.permissionGroup)
            ? cell.permissionGroup
            : [];

          if (JSON.stringify(fieldGroups.sort()) !== JSON.stringify(cellGroups.sort())) {
            // 同步权限组
            cell.permissionGroup = [...fieldGroups];
            hasChanges = true;
          }
        }
      }
    }
  }

  // 如果有变化，更新表格数据
  if (hasChanges) {
    excelTable.value = [...currentTableData];
    console.log("已同步所有表单字段权限组到单元格");
  }
}

function openVersion(id: string) {
  if (!id) return;
  router.push({ name: "InspectionFormsView", params: { id } });
}

// 浮窗相关函数
function toggleFieldsPanel() {
  showFieldsPanel.value = !showFieldsPanel.value;
  if (showFieldsPanel.value && !isMinimized.value) {
    // 确保浮窗在可视区域内
    const maxX = window.innerWidth - panelSize.value.width - 20;
    const maxY = window.innerHeight - panelSize.value.height - 20;
    panelPosition.value.x = Math.max(20, Math.min(panelPosition.value.x, maxX));
    panelPosition.value.y = Math.max(20, Math.min(panelPosition.value.y, maxY));
  }
  // 重置收起状态
  if (showFieldsPanel.value) {
    isMinimized.value = false;
    panelSize.value.width = 800; // 确保展开时的正确宽度
  }
}

function closeFieldsPanel() {
  showFieldsPanel.value = false;
  isMinimized.value = false;
}

function toggleMinimize() {
  isMinimized.value = !isMinimized.value;
  // 切换宽度
  if (isMinimized.value) {
    panelSize.value.width = 300; // 收起时的宽度
  } else {
    panelSize.value.width = 800; // 展开时的宽度
  }
}

function startDrag(event: MouseEvent) {
  isDragging.value = true;
  const rect = (event.target as HTMLElement).getBoundingClientRect();
  dragOffset.value = {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top,
  };

  const handleMouseMove = (e: MouseEvent) => {
    if (!isDragging.value) return;

    const newX = e.clientX - dragOffset.value.x;
    const newY = e.clientY - dragOffset.value.y;

    // 限制在窗口范围内，使用当前宽度
    const currentWidth = panelSize.value.width;
    const maxX = window.innerWidth - currentWidth;
    const maxY = window.innerHeight - panelSize.value.height;

    panelPosition.value = {
      x: Math.max(0, Math.min(newX, maxX)),
      y: Math.max(0, Math.min(newY, maxY)),
    };
  };

  const handleMouseUp = () => {
    isDragging.value = false;
    document.removeEventListener("mousemove", handleMouseMove);
    document.removeEventListener("mouseup", handleMouseUp);
  };

  document.addEventListener("mousemove", handleMouseMove);
  document.addEventListener("mouseup", handleMouseUp);
}

// 字段类型相关辅助函数
function getFieldTypeColor(type: string): string {
  const colorMap: Record<string, string> = {
    string: "primary",
    number: "success",
    date: "warning",
    array: "info",
  };
  return colorMap[type] || "primary";
}

function getFieldTypeLabel(type: string): string {
  const labelMap: Record<string, string> = {
    string: "文本",
    number: "数字",
    date: "日期",
    array: "数组",
  };
  return labelMap[type] || type;
}

// 判断是否为表单字段类型（需要权限组配置的类型）
function isFormFieldType(type: string): boolean {
  const formFieldTypes = ["string", "number", "date", "array"];
  return formFieldTypes.includes(type);
}

onMounted(() => {});
</script>

<style lang="less" scoped>
.form-view {
  background-color: #fff;

  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 0 0;

    .left {
      .title {
        display: flex;
        align-items: center;
        gap: 8px;

        .name {
          font-size: 18px;
          font-weight: 600;
        }

        .title-input {
        }
      }

      .meta {
        margin-top: 6px;
        color: #888;
        font-size: 12px;
        display: flex;
        align-items: center;
        gap: 8px;

        .dot {
          color: #bbb;
        }
      }
    }

    .right {
      display: flex;
      align-items: center;
    }
  }

  .toolbar {
    display: flex;
    align-items: center;
    gap: 8px;

    .grow {
      flex: 1;
    }
  }

  .visual-placeholder {
    color: #999;
    padding: 24px 0;
  }

  .visual-editor {
    .ve-toolbar {
      margin: 8px 0;
    }

    /* Make embedded JbExcel fill available height */
    .excel-embed {
      height: calc(100vh - 320px);
      min-height: 420px;
    }

    .excel-embed > .jb-excel {
      height: 100%;
    }

    .excel-embed > .jb-excel > .main {
      height: 100%;
    }

    .row-card {
      margin-bottom: 12px;
    }

    .row-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 8px;
    }

    .fields {
      margin-top: 8px;
    }

    .field-card {
      border: 1px solid #eee;
      border-radius: 6px;
      padding: 8px;
      margin-bottom: 8px;
    }

    .field-head {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 6px;
    }

    .merge-controls {
      margin-right: 6px;
    }

    .grid-24 {
      position: relative;
      padding: 6px 0 10px;
    }

    .grid-bg {
      display: flex;
      gap: 2px;
    }

    .grid-bg .grid-cell {
      flex: 1;
      height: 8px;
      background: repeating-linear-gradient(
        90deg,
        #f5f5f5,
        #f5f5f5 8px,
        #f0f0f0 8px,
        #f0f0f0 16px
      );
      border-radius: 2px;
    }

    .grid-row {
      display: flex;
      gap: 6px;
      margin-top: 8px;
    }

    .grid-block {
      height: 32px;
      background: #f9fafb;
      border: 1px dashed #cfd8dc;
      border-radius: 4px;
      display: flex;
      align-items: center;
      padding: 0 8px;
    }

    .grid-block-title {
      color: #607d8b;
      font-size: 12px;
    }

    .row-tips {
      color: #777;
      font-size: 12px;
      margin-top: 6px;
    }

    .preview-block {
      margin-top: 12px;
      padding-top: 8px;
      border-top: 1px dashed #eee;
    }
  }

  .fields-manager {
    .toolbar {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 12px;
    }
  }
}

.ml8 {
  margin-left: 8px;
}

.mr8 {
  margin-right: 8px;
}

.mt8 {
  margin-top: 8px;
}

.mt12 {
  margin-top: 12px;
}

// 浮窗样式
.fields-floating-panel {
  position: fixed;
  background: #fff;
  border: 1px solid #e4e7ed;
  border-radius: 8px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  z-index: 1000;
  overflow: hidden;
  min-width: 300px;
  min-height: 200px;
  transition: width 0.3s ease;

  .panel-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 16px;
    background: #f8f9fa;
    border-bottom: 1px solid #e4e7ed;
    cursor: move;
    user-select: none;

    .panel-title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 500;
      color: #303133;

      .el-icon {
        color: #409eff;
      }
    }

    .panel-actions {
      display: flex;
      gap: 4px;

      .el-button {
        width: 28px;
        height: 28px;
        border-radius: 4px;

        &:hover {
          background-color: #ecf5ff;
        }
      }
    }
  }

  .panel-content {
    padding: 16px;

    .panel-toolbar {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 12px;
      padding-bottom: 8px;
      border-bottom: 1px solid #f0f0f0;
    }

    .debug-info {
      margin-bottom: 12px;
      padding: 8px;
      background: #f5f5f5;
      border-radius: 4px;
      font-size: 12px;
      color: #666;
    }

    .fields-table-container {
      max-height: 350px;
      overflow-y: auto;

      .el-table {
        font-size: 12px;

        .el-table__header th {
          background: #fafafa;
          font-weight: 500;
        }

        .el-input {
          font-size: 12px;
        }

        .el-select {
          font-size: 12px;
        }
      }
    }
  }

  // 收起状态 - 只隐藏工具栏和调试信息，保持表格可见
  &.minimized {
    .panel-content {
      .panel-toolbar,
      .debug-info {
        display: none;
      }
    }
  }
}

// 系统字段样式
.field-name-cell {
  display: flex;
  align-items: center;
  gap: 8px;

  .system-tag {
    flex-shrink: 0;
    font-size: 10px;
    padding: 2px 4px;
  }
}

.text-muted {
  color: #909399;
  font-size: 12px;
}

.is-error {
  .el-input__inner {
    border-color: #f56c6c;
  }
}

@keyframes slideUp {
  from {
    transform: translateY(20px);
    opacity: 0;
  }

  to {
    transform: translateY(0);
    opacity: 1;
  }
}
</style>
