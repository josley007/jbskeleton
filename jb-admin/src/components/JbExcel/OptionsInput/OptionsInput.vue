<template>
  <div class="options-input">
    <div class="options-header">
      <span class="label">选项配置</span>
      <div class="actions">
        <el-button
          v-if="localOptionsSource === 'api' && localApiSource && localApiSource.trim() && apiOptions.length > 0"
          type="success" size="small" @click="refreshApiData" :loading="isLoadingApi" link>
          <el-icon>
            <Refresh />
          </el-icon>
          刷新数据
        </el-button>
        <el-button v-if="localOptionsSource === 'api' && localApiSource && localApiSource.trim()"
          :type="apiOptions.length > 0 ? 'info' : 'primary'" size="small" @click="fetchApiData" :loading="isLoadingApi">
          <el-icon>
            <Download />
          </el-icon>
          {{ apiOptions.length > 0 ? '重新获取' : '获取API数据' }}
        </el-button>

      </div>
    </div>

    <!-- 数据来源与API配置（组件内自包含） -->
    <div v-if="canAddOptions" class="source-config">
      <div class="source-row">
        <span class="source-label">数据来源</span>
        <el-radio-group v-model="localOptionsSource" size="small" @change="onSourceChange">
          <el-radio-button label="api">API</el-radio-button>
          <el-radio-button label="manual">手动配置</el-radio-button>
        </el-radio-group>
      </div>
      <div v-if="localOptionsSource === 'api'" class="api-config">
        <el-input v-model="localApiSource" placeholder="选项API地址（GET）" clearable />
        <el-input v-model="localApiParser" type="textarea" :rows="8"
          placeholder="自定义解析器JS代码，已定义API结果存储在变量data，通过设置 result = [...] 来返回选项数组；result数组中必须包含字段label、value；
          内置解析器示例：
          ```
          result = data.map(item => ({
            label: item.name,
            value: item.id
          }));
          ```
          "
           />
        <div class="api-actions">
          <el-button type="success" size="small" @click="applyApiConfig">
            <el-icon>
              <Check />
            </el-icon>
            应用配置
          </el-button>
          <el-button type="info" size="small" @click="showExampleDialog = true" link>
            查看示例
          </el-button>
        </div>
      </div>
    </div>

    <div v-if="canAddOptions" class="options-list">
      <!-- API状态显示 -->
      <div v-if="usingApiSource" class="api-status">
        <div v-if="isLoadingApi" class="status-item loading">
          <el-icon class="is-loading">
            <Loading />
          </el-icon>
          <span>正在从API获取数据...</span>
        </div>
        <div v-else-if="apiError" class="status-item error">
          <el-icon>
            <WarningFilled />
          </el-icon>
          <span>API获取失败: {{ apiError }}</span>
        </div>
        <div v-else-if="apiOptions.length > 0" class="status-item success">
          <el-icon>
            <SuccessFilled />
          </el-icon>
          <div>
            <p>已从API获取到 {{ apiOptions.length }} 个选项</p>
            <p v-if="localApiParser && localApiParser.trim()" class="parser-info">
              (使用自定义解析器)
            </p>
          </div>
        </div>
        <div v-else class="status-item warning">
          <el-icon>
            <InfoFilled />
          </el-icon>
          <span>点击"获取API数据"按钮来获取选项数据</span>
        </div>

        <el-button type="text" size="small" @click="showRawDataDialog = true" class="view-raw-data-btn">
          查看原始数据
        </el-button>
      </div>

      <!-- 手动配置的选项 -->
      <div v-else class="manual-options-section">
        <div class="manual-actions mb-10">
          <el-button type="primary" size="small" @click="addOption" :disabled="!canAddOptions">
            <el-icon>
              <Plus />
            </el-icon>
            添加选项
          </el-button>
          <el-button type="success" size="small" @click="applyOptions">
            <el-icon>
              <Check />
            </el-icon>
            应用
          </el-button>
          <el-button v-if="localOptions.length > 0" type="info" size="small" @click="clearAll" link>
            清空所有
          </el-button>
        </div>
        <div v-for="(option, index) in localOptions" :key="option.__key || index" class="option-item">
          <div class="option-inputs">
            <el-input v-model="option.label" placeholder="选项文本" size="small" />
            <el-input v-model="option.value" placeholder="选项值" size="small" />
          </div>
          <el-button type="danger" size="small" @click="removeOption(index)" :icon="Delete" />
        </div>

        <div v-if="localOptions.length === 0" class="empty-state">
          <el-text type="info">暂无选项，点击"添加选项"来创建第一个选项</el-text>
        </div>
      </div>

      <!-- API选项显示 -->
      <div v-if="usingApiSource && apiOptions.length > 0" class="api-options">
        <div class="api-options-header">
          <el-text type="primary" size="small">API获取的选项数据:</el-text>
        </div>
        <div class="api-options-list">
          <div v-for="(option, index) in apiOptions" :key="index" class="api-option-item">
            <span class="option-label">{{ option.label }}</span>
            <span class="option-value">{{ option.value }}</span>
          </div>
        </div>
      </div>

      <div v-if="(localOptions.length > 0 && !usingApiSource) || (usingApiSource && apiOptions.length > 0)"
        class="help-text">
        <el-text type="info" size="small">
          <el-icon>
            <InfoFilled />
          </el-icon>
          <span v-if="usingApiSource">选项数据来源于API接口，将在运行时动态获取（不保存到数据库）</span>
          <span v-else>选项文本用于显示，选项值用于保存到数据库</span>
        </el-text>
      </div>

      <!-- 预览区域 -->
      <div v-if="displayOptions.length > 0 && canAddOptions" class="preview-section">
        <div class="preview-header">
          <el-text type="primary" size="small">
            <el-icon>
              <View />
            </el-icon>
            预览效果
          </el-text>
        </div>
        <div class="preview-content">
          <!-- 下拉选择预览 -->
          <el-select v-if="formType === 'select'" placeholder="请选择" size="small" style="width: 200px">
            <el-option v-for="option in validOptions" :key="option.value" :label="option.label" :value="option.value" />
          </el-select>

          <!-- 单选框预览 -->
          <el-radio-group v-else-if="formType === 'radio'" size="small">
            <el-radio v-for="option in validOptions" :key="option.value" :label="option.value">
              {{ option.label }}
            </el-radio>
          </el-radio-group>

          <!-- 多选框预览 -->
          <el-checkbox-group v-else-if="formType === 'checkbox'" size="small">
            <el-checkbox v-for="option in validOptions" :key="option.value" :label="option.value">
              {{ option.label }}
            </el-checkbox>
          </el-checkbox-group>
        </div>
      </div>
    </div>

    <div v-else class="disabled-state">
      <el-text type="info">当前类型不支持选项配置</el-text>
    </div>

    <!-- 示例代码弹窗 -->
    <el-dialog v-model="showExampleDialog" title="自定义API解析器代码示例" width="600px">
      <pre><code>{{ exampleCode }}</code></pre>
      <template #footer>
        <el-button @click="showExampleDialog = false">关闭</el-button>
      </template>
    </el-dialog>

    <!-- 原始API数据弹窗 -->
    <el-dialog v-model="showRawDataDialog" title="API原始响应数据" width="700px">
      <div v-if="rawApiResponse">
        <pre class="raw-data-display">{{ JSON.stringify(rawApiResponse, null, 2) }}</pre>
      </div>
      <div v-else>
        <el-text type="info">暂无原始数据</el-text>
      </div>
      <template #footer>
        <el-button @click="showRawDataDialog = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, computed, onMounted, nextTick } from 'vue'
import { Plus, Delete, InfoFilled, View, Refresh, Loading, WarningFilled, SuccessFilled, Download, Check } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'

interface Option {
  __key?: string
  label: string
  value: string
}

interface ApiOption {
  label?: string
  value?: string
  name?: string
  id?: string | number
  [key: string]: any
}

const props = defineProps<{
  modelValue?: Option[]
  formType?: string
  apiSource?: string
  apiParser?: string
  optionsSource?: 'api' | 'manual'
}>()

const emit = defineEmits<{
  'update:modelValue': [value: Option[]]
  'update:apiSource': [value: string]
  'update:apiParser': [value: string]
  'update:optionsSource': [value: 'api' | 'manual']
  'change': [value: Option[]]
  'options-change': [options: Option[], apiSource: string, apiParser: string, optionsSource: 'api' | 'manual']
}>()

const localOptions = ref<Option[]>([])
const apiOptions = ref<Option[]>([])
const isLoadingApi = ref(false)
const apiError = ref('')
const showExampleDialog = ref(false)
const rawApiResponse = ref<any>(null)
const showRawDataDialog = ref(false)
const exampleCode = ref(`// 示例1：简单数组映射
result = data.map(item => ({
  label: item.name,
  value: item.id
}));

// 示例2：嵌套数据结构
if (data.response && data.response.items) {
  result = data.response.items.map(item => ({
    label: item.title + ' (' + item.code + ')',
    value: item.uuid
  }));
}

// 示例3：带过滤的处理
result = data
  .filter(item => item.active === true)
  .map(item => ({
    label: item.displayName,
    value: item.identifier
  }));

// 示例4：复杂转换
if (data.departments) {
  data.departments.forEach(dept => {
    dept.users.forEach(user => {
      result.push({
        label: dept.name + ' - ' + user.name,
        value: user.id
      });
    });
  });
}

// 示例5：处理不同响应格式
if (data.code && data.data) {
  // 如果API返回 {code: 200, data: [...]}
  result = data.data.map(item => ({
    label: item.label || item.name,
    value: item.value || item.id
  }));
} else if (Array.isArray(data)) {
  // 如果API直接返回数组
  result = data.map(item => ({
    label: item.name || item.title,
    value: item.id || item.key
  }));
} else if (data.items) {
  // 如果数据在items字段中
  result = data.items.map(item => ({
    label: item.text,
    value: item.value
  }));
}`)
let updateTimer: ReturnType<typeof setTimeout> | null = null
let configTimer: ReturnType<typeof setTimeout> | null = null

// 本地配置（独立维护，不直接绑定父组件）
const localApiSource = ref<string>('')
const localApiParser = ref<string>('')
const localOptionsSource = ref<'api' | 'manual'>('manual')

// 计算是否可以添加选项
const canAddOptions = computed(() => {
  return ['select', 'checkbox', 'radio'].includes(props.formType || '')
})

// 计算有效的选项（用于预览）
const validOptions = computed(() => {
  return displayOptions.value
})

// 计算当前使用的选项模式
const usingApiSource = computed(() => {
  return localOptionsSource.value === 'api' && !!(localApiSource.value && localApiSource.value.trim()) && !apiError.value
})

// 计算最终的选项数据 - 区分保存到数据库和显示用的数据
const finalOptions = computed(() => {
  // 如果使用API源，不保存API选项到数据库，只保存空数组
  // API选项将在运行时获取
  if (usingApiSource.value) {
    return []
  }
  // 只有手动配置的选项才保存到数据库
  return localOptions.value.filter(option =>
    option.label.trim() && option.value.trim()
  )
})

// 计算用于显示和预览的选项数据
const displayOptions = computed(() => {
  // 如果有API数据源，优先使用API选项进行显示
  if (usingApiSource.value && apiOptions.value.length > 0) {
    return apiOptions.value
  }
  // 否则使用手动配置的选项
  return localOptions.value.filter(option =>
    option.label.trim() && option.value.trim()
  )
})

// 从API获取选项
const fetchOptionsFromApi = async (apiUrl: string) => {
  if (!apiUrl || !apiUrl.trim()) {
    apiOptions.value = []
    apiError.value = ''
    return
  }

  isLoadingApi.value = true
  apiError.value = ''

  try {
    // 使用新的外部API请求函数
    const { externalApiRequest, parseApiResponse } = await import('@/libs/externalApi')

    const response = await externalApiRequest({
      url: apiUrl.trim(),
      method: 'GET'
    })

    // 保存原始API响应数据
    rawApiResponse.value = response

    // 检查是否有错误
    if (response.error) {
      alert('获取数据失败: ' + response.message)
      throw new Error(response.message || '获取数据失败')
    }

    // 使用解析器解析API响应
    const parserCode = localApiParser.value || ''
    const parsedOptions = parseApiResponse(response, parserCode)

    apiOptions.value = parsedOptions
    apiError.value = ''

    // 不需要更新选项数据到父组件，API选项不保存到数据库
    // updateOptionsImmediate()
  } catch (error) {
    console.error('Failed to fetch options from API:', error)
    apiError.value = error instanceof Error ? error.message : '获取数据失败'
    alert('数据解析失败: ' + apiError.value)
    apiOptions.value = []
    // updateOptionsImmediate()
  } finally {
    isLoadingApi.value = false
  }
}
const initOptions = () => {
  // 初始化本地配置
  localApiSource.value = props.apiSource || ''
  localApiParser.value = props.apiParser || ''
  localOptionsSource.value = (props.optionsSource as any) || 'manual'

  // 初始化本地选项数据
  if (props.modelValue && Array.isArray(props.modelValue)) {
    localOptions.value = props.modelValue.map(option => ({
      ...option,
      __key: option.__key || `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    }))
  } else {
    localOptions.value = []
  }
}

// 添加选项
const addOption = () => {
  if (!canAddOptions.value) return

  // 如果当前是API模式，自动切换到手动模式
  if (localOptionsSource.value === 'api') {
    localOptionsSource.value = 'manual'
    // 只更新来源模式，API配置需要用户点击应用按钮
    emit('update:optionsSource', localOptionsSource.value)
  }

  const newOption = {
    label: '',
    value: ''
  }
  localOptions.value.push(newOption)
  // 不再立即更新选项数据到父组件，需要用户手动点击应用按钮
}

// 删除选项
const removeOption = (index: number) => {
  localOptions.value.splice(index, 1)
  // 不再立即更新选项数据到父组件，需要用户手动点击应用按钮
}

// 清空所有选项
const clearAll = () => {
  // 如果当前是API模式，自动切换到手动模式
  if (localOptionsSource.value === 'api') {
    localOptionsSource.value = 'manual'
    // 只更新来源模式，API配置需要用户点击应用按钮
    emit('update:optionsSource', localOptionsSource.value)
  }

  localOptions.value = []
  // 不再立即更新选项数据到父组件，需要用户手动点击应用按钮
}

// 应用选项配置
const applyOptions = () => {
  // 过滤掉空的选项，只保留有效的选项
  const validOptions = localOptions.value.filter(option =>
    option.label.trim() && option.value.trim()
  )

  // 通知父组件更新
  emit('options-change', validOptions, localApiSource.value, localApiParser.value, localOptionsSource.value)

  // 显示成功提示
  ElMessage.success('选项配置已应用')
}

// 应用API配置
const applyApiConfig = () => {
  // 通知父组件更新API配置
  emit('update:apiSource', localApiSource.value)
  emit('update:apiParser', localApiParser.value)
  emit('update:optionsSource', localOptionsSource.value)

  // 同时发出options-change事件来触发单元格属性更新
  emit('options-change', localOptions.value, localApiSource.value, localApiParser.value, localOptionsSource.value)

  // 显示成功提示
  ElMessage.success('API配置已应用')

  // 如果有API源，自动获取数据
  if (localApiSource.value && localApiSource.value.trim()) {
    fetchOptionsFromApi(localApiSource.value.trim())
  }
}

// 刷新API数据（相同功能，不同按钮）
const refreshApiData = () => {
  if (localApiSource.value && localApiSource.value.trim()) {
    fetchOptionsFromApi(localApiSource.value.trim())
  }
}

// 手动获取API数据
const fetchApiData = () => {
  if (localApiSource.value && localApiSource.value.trim()) {
    fetchOptionsFromApi(localApiSource.value.trim())
  }
}

// 更新选项到父组件（防抖版本）
// 刷新API数据（相同功能，不同按钮）

// 监听外部值变化（响应所有变化）
watch(() => props.modelValue, (newValue) => {
  if (newValue && Array.isArray(newValue)) {
    localOptions.value = newValue.map(option => ({
      ...option,
      __key: option.__key || `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    }))
  } else {
    localOptions.value = []
  }
}, { deep: true })

// 同步父组件传入的API源、解析器与来源选择
watch(() => props.apiSource, (newApiSource) => {
  localApiSource.value = newApiSource || ''
  // 当API源变化时，重置API相关状态
  if (localApiSource.value !== newApiSource) {
    apiOptions.value = []
    apiError.value = ''
    rawApiResponse.value = null
  }
})
watch(() => props.apiParser, (newParser) => {
  localApiParser.value = newParser || ''
  // 当解析器变化时，重置API相关状态
  if (localApiParser.value !== newParser) {
    apiOptions.value = []
    apiError.value = ''
  }
})
watch(() => props.optionsSource, (newSource) => {
  localOptionsSource.value = (newSource as any) || 'manual'
  // 当来源变化时，重置API相关状态
  if (localOptionsSource.value !== newSource) {
    apiOptions.value = []
    apiError.value = ''
    rawApiResponse.value = null
  }
})

// 监听类型变化
watch(() => props.formType, (newType) => {
  if (!['select', 'checkbox', 'radio'].includes(newType || '')) {
    localOptions.value = []
    // 不再立即更新选项数据到父组件，需要用户手动点击应用按钮
  }
})

onMounted(() => {
  initOptions()

  // 不再自动获取API数据，需要用户手动点击按钮
  // 如果已有API数据，可以显示状态
})

// 选项来源切换
const onSourceChange = () => {
  emit('update:optionsSource', localOptionsSource.value)
  // 不再立即更新选项数据到父组件，需要用户手动点击应用按钮
}

// 配置变更防抖同步到父组件
const emitConfigDebounced = () => {
  if (configTimer) clearTimeout(configTimer)
  configTimer = setTimeout(() => {
    emit('update:apiSource', localApiSource.value)
    emit('update:apiParser', localApiParser.value)
    emit('update:optionsSource', localOptionsSource.value)
    // 不再立即更新选项数据到父组件，需要用户手动点击应用按钮
  }, 300)
}
</script>

<style scoped lang="less">
.options-input {
  .source-config {
    margin-bottom: 12px;

    .source-row {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 8px;

      .source-label {
        color: #606266;
        font-size: 13px;
        min-width: 68px;
      }
    }

    .api-config {
      display: flex;
      flex-direction: column;
      gap: 8px;

      .api-actions {
        display: flex;
        gap: 8px;
        align-items: center;
        margin-top: 4px;
      }
    }
  }

  .options-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;

    .label {
      font-weight: 500;
      color: #303133;
    }

    .actions {
      display: flex;
      gap: 8px;
      align-items: center;
    }
  }

  .options-list {
    .api-status {
      margin-bottom: 12px;

      .status-item {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 8px 12px;
        border-radius: 4px;
        font-size: 14px;

        &.loading {
          background-color: #f0f9ff;
          border: 1px solid #e1f5fe;
          color: #1976d2;
        }

        &.success {
          background-color: #f0f9f0;
          border: 1px solid #c8e6c8;
          color: #2e7d32;

          .view-raw-data-btn {
            margin-left: 8px;
            font-size: 12px;
            color: #409eff;
          }
        }

        &.error {
          background-color: #fff3f3;
          border: 1px solid #ffcccb;
          color: #d32f2f;
        }

        &.warning {
          background-color: #fff8e1;
          border: 1px solid #ffecb3;
          color: #f57c00;
        }
      }
    }

    .api-options {
      .api-options-header {
        margin-bottom: 8px;
        font-weight: 500;
      }

      .api-options-list {
        max-height: 200px;
        overflow-y: auto;
        border: 1px solid #e4e7ed;
        border-radius: 4px;

        .api-option-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 8px 12px;
          border-bottom: 1px solid #f5f7fa;

          &:last-child {
            border-bottom: none;
          }

          &:hover {
            background-color: #f5f7fa;
          }

          .option-label {
            font-weight: 500;
            color: #303133;
          }

          .option-value {
            color: #909399;
            font-size: 12px;
            background-color: #f0f2f5;
            padding: 2px 6px;
            border-radius: 2px;
          }
        }
      }
    }



    .option-item {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 8px;

      &.has-error {
        .option-inputs {
          :deep(.el-input__wrapper) {
            border-color: #f56c6c;
            box-shadow: 0 0 0 1px #f56c6c inset;
          }
        }
      }

      .option-inputs {
        flex: 1;
        display: flex;
        gap: 8px;

        .el-input {
          flex: 1;
        }
      }
    }

    .empty-state {
      padding: 20px;
      text-align: center;
      background-color: #fafafa;
      border: 1px dashed #dcdfe6;
      border-radius: 4px;
    }

    .help-text {
      margin-top: 8px;
      padding: 8px 12px;
      background-color: #f0f9ff;
      border: 1px solid #e1f5fe;
      border-radius: 4px;

      .el-text {
        display: flex;
        align-items: center;
        gap: 4px;
      }
    }

    .preview-section {
      margin-top: 16px;
      padding: 12px;
      background-color: #f8f9fa;
      border: 1px solid #e9ecef;
      border-radius: 6px;

      .preview-header {
        margin-bottom: 8px;

        .el-text {
          display: flex;
          align-items: center;
          gap: 4px;
          font-weight: 500;
        }
      }

      .preview-content {
        :deep(.el-radio-group) {
          .el-radio {
            margin-right: 12px;
            margin-bottom: 8px;
          }
        }

        :deep(.el-checkbox-group) {
          .el-checkbox {
            margin-right: 12px;
            margin-bottom: 8px;
          }
        }
      }
    }
  }

  .disabled-state {
    padding: 20px;
    text-align: center;
    background-color: #f5f7fa;
    border: 1px solid #e4e7ed;
    border-radius: 4px;
  }
}

:deep(.el-dialog) {
  .el-dialog__body {
    pre {
      background-color: #f6f8fa;
      border: 1px solid #e1e4e9;
      border-radius: 6px;
      padding: 16px;
      overflow-x: auto;
      font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
      font-size: 12px;
      line-height: 1.45;
      white-space: pre-wrap;
      word-wrap: break-word;

      code {
        background: none;
        border: none;
        padding: 0;
        font-size: inherit;
      }
    }

    .raw-data-display {
      background-color: #f8f9fa;
      border: 1px solid #dee2e6;
      border-radius: 4px;
      padding: 12px;
      max-height: 400px;
      overflow-y: auto;
      font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
      font-size: 11px;
      line-height: 1.4;
      color: #212529;
    }
  }
}
</style>
