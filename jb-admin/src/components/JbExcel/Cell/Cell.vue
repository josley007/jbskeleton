<template>
    <td ref="cellTd" :colspan="col.cols" :rowspan="col.rows" :class="cellClass" :style="cellStyle"
        @contextmenu.prevent.stop="mode === 'design' && $emit('contextmenu', $event)">
        <div v-if="col.attributes && ['input', 'checkbox', 'radio', 'ngok_radio', 'select', 'datetime', 'date', 'signdate', 'signatureDate'].includes(col.attributes.type)"
            class="cell-form" :class="{ 'system-field': isSystemField }" :style="cellFormFlexStyle(col.attributes)">
            <!-- Invisible overlay to prevent clicking in design mode -->
            <div v-if="mode === 'design'" class="design-overlay"></div>
            <el-input v-if="col.attributes.type === 'input'"
                :placeholder="col.attributes.placeholder || `输入${formatFieldId(safeFieldId)}`"
                v-model="formData[safeFieldId]" @change="$emit('update:formData', safeFieldId, $event)"
                style="width: 100%; max-width: 240px;" />
            <el-checkbox-group v-else-if="col.attributes.type === 'checkbox'" class="form-inline-group"
                :style="choiceGroupStyle(col.attributes)" v-model="formData[safeFieldId]"
                @change="$emit('update:formData', safeFieldId, $event)"
                style="width: 100%;">
                <el-checkbox v-for="(opt, k) in finalOptions" :key="k" :value="opt.value">{{ opt.label ||
                    opt.value }}</el-checkbox>
            </el-checkbox-group>
            <el-radio-group v-else-if="col.attributes.type === 'radio' || col.attributes.type === 'ngok_radio'" class="form-inline-group"
                :style="choiceGroupStyle(col.attributes)" v-model="formData[safeFieldId]"
                :class="{ 'ng-warning': isNgWarning }"
                style="width: 100%;">
                <el-radio v-for="(opt, k) in finalOptions" :key="k" :value="opt.value" @click.native.prevent="onClickRadioOption(opt.value)" :class="{ 'ng-option': opt.value === 'NG' }">{{ opt.label ||
                    opt.value }}</el-radio>
            </el-radio-group>
            <el-select v-else-if="col.attributes.type === 'select'" filterable
                :placeholder="col.attributes.placeholder || '请选择'" v-model="formData[safeFieldId]"
                @change="$emit('update:formData', safeFieldId, $event)"
                style="width: 100%; max-width: 240px;">
                <el-option v-for="(opt, k) in finalOptions" :key="k" :label="opt.label || opt.value"
                    :value="opt.value || opt.label" />
            </el-select>
            <el-date-picker v-else-if="['datetime', 'date', 'signdate', 'signatureDate'].includes(col.attributes.type)"
                :type="col.attributes.type === 'datetime' ? 'datetime' : 'date'"
                :placeholder="col.attributes.placeholder || (col.attributes.type === 'datetime' ? '请选择日期时间' : '请选择日期')"
                v-model="formData[safeFieldId]" @change="$emit('update:formData', safeFieldId, $event)"
                style="width: 100%; max-width: 240px;" />
        </div>
        <!-- 渲染模式下的输入控件 -->
        <div v-else-if="mode === 'render' && col.attributes && ['input', 'checkbox', 'radio', 'ngok_radio', 'select', 'datetime', 'date', 'signdate', 'signatureDate'].includes(col.attributes.type)"
            class="cell-form" :class="{ 'system-field': isSystemField }" :style="cellFormFlexStyle(col.attributes)">
            <el-input v-if="col.attributes.type === 'input'"
                :placeholder="col.attributes.placeholder || `输入${formatFieldId(safeFieldId)}`"
                v-model="formData[safeFieldId]" @change="$emit('update:formData', safeFieldId, $event)"
                style="width: 100%; max-width: 240px;" />
            <el-checkbox-group v-else-if="col.attributes.type === 'checkbox'" class="form-inline-group"
                :style="choiceGroupStyle(col.attributes)" v-model="formData[safeFieldId]"
                @change="$emit('update:formData', safeFieldId, $event)"
                style="width: 100%;">
                <el-checkbox v-for="(opt, k) in finalOptions" :key="k" :value="opt.value">{{ opt.label ||
                    opt.value }}</el-checkbox>
            </el-checkbox-group>
            <el-radio-group v-else-if="col.attributes.type === 'radio' || col.attributes.type === 'ngok_radio'" class="form-inline-group"
                :style="choiceGroupStyle(col.attributes)" v-model="formData[safeFieldId]"
                :class="{ 'ng-warning': isNgWarning }"
                style="width: 100%;">
                <el-radio v-for="(opt, k) in finalOptions" :key="k" :value="opt.value" @click.native.prevent="onClickRadioOption(opt.value)" :class="{ 'ng-option': opt.value === 'NG' }">{{ opt.label ||
                    opt.value }}</el-radio>
            </el-radio-group>
            <el-select v-else-if="col.attributes.type === 'select'" filterable
                :placeholder="col.attributes.placeholder || '请选择'" v-model="formData[safeFieldId]"
                @change="$emit('update:formData', safeFieldId, $event)"
                style="width: 100%; max-width: 240px;">
                <el-option v-for="(opt, k) in finalOptions" :key="k" :label="opt.label || opt.value"
                    :value="opt.value || opt.label" />
            </el-select>
            <el-date-picker v-else-if="['datetime', 'date', 'signdate', 'signatureDate'].includes(col.attributes.type)"
                :type="col.attributes.type === 'datetime' ? 'datetime' : 'date'"
                :placeholder="col.attributes.placeholder || (col.attributes.type === 'datetime' ? '请选择日期时间' : '请选择日期')"
                v-model="formData[safeFieldId]" @change="$emit('update:formData', safeFieldId, $event)"
                style="width: 100%; max-width: 240px;" />
        </div>
        <!-- 渲染模式下的文本和图片显示 -->
        <div v-else-if="mode === 'render'" class="cell-text">
            <span v-if="col.attributes.type === 'text'">
                {{ col.attributes.text }}
            </span>
            <img v-else-if="col.attributes.type === 'image'" :src="`${publicUrl}${col.attributes.text}`"
                @load="$emit('cell-content-change')" />
            <div v-else-if="col.attributes.type === 'formula'" style="color: #40a9ff">
                公式
            </div>
            <div v-else-if="col.attributes.type === 'fileId'" style="color: #bfbfbf">
                文件编号
            </div>
        </div>
        <!-- 设计模式下的文本和图片显示 -->
        <div v-else class="cell-text">
            <span v-if="col.attributes.type === 'text'">
                {{ col.attributes.text }}
            </span>
            <img v-else-if="col.attributes.type === 'image'" :src="`${publicUrl}${col.attributes.text}`"
                @load="$emit('cell-content-change')" />
            <div v-else-if="col.attributes.type === 'formula'" style="color: #40a9ff">
                公式
            </div>
            <div v-else-if="col.attributes.type === 'fileId'" style="color: #bfbfbf">
                文件编号
            </div>
        </div>
    </td>
</template>

<script setup>
import { computed, inject, watch, ref, defineExpose, onMounted } from 'vue';

// 暴露td元素给父组件
const cellTd = ref(null);
defineExpose({ cellTd });
const props = defineProps({
    col: { type: Object, required: true },
    rowIndex: { type: Number, required: true },
    colIndex: { type: Number, required: true },
    selected: { type: Boolean, default: false },
    preview: { type: Boolean, default: false },
    cellClass: { type: [String, Object, Array], default: '' },
    cellStyle: { type: [String, Object, Array], default: '' },
    publicUrl: { type: String, default: '' },
    formatFieldId: { type: Function, default: (id) => id },
    cellFormFlexStyle: { type: Function, default: () => ({}) },
    choiceGroupStyle: { type: Function, default: () => ({}) },
    mode: { type: String, default: 'design' },
    formData: { type: Object, default: () => ({}) },
    formField: { type: [String, Number], default: '' },
    fields: { type: Array, default: () => [] },
});

// define emit
const emit = defineEmits(['cell-content-change', 'update:formData']);

// API选项相关
const apiOptions = ref([]);
const isLoadingApi = ref(false);
const apiError = ref('');

// 计算最终使用的选项
const finalOptions = computed(() => {
    const attrs = props.col?.attributes || {};

    if (attrs.optionsSource === 'api' && attrs.optionsApiSource && attrs.optionsApiSource.trim()) {
        // 使用API选项
        return apiOptions.value.length > 0 ? apiOptions.value : [];
    } else {
        // 使用手动配置的选项，确保返回的是数组
        const manualOptions = attrs.options || [];
        // 深拷贝以确保响应式更新
        return JSON.parse(JSON.stringify(manualOptions));
    }
});

// 检查当前字段是否为系统字段
const isSystemField = computed(() => {
    const fieldId = safeFieldId.value;
    if (!fieldId || !props.fields || props.fields.length === 0) {
        return false;
    }
    const field = props.fields.find(f => f.id === fieldId);
    return field ? field.isSystem : false;
});

// 检查是否需要NG警告样式
const isNgWarning = computed(() => {
    const attrs = props.col?.attributes || {};
    if (attrs.type === 'ngok_radio') {
        const currentValue = props.formData[safeFieldId.value];
        return currentValue === 'NG';
    }
    return false;
});

// 提供安全的字段ID，如果为空则使用通用临时ID（仅用于显示，不保存）
const safeFieldId = computed(() => {
    const attrs = props.col?.attributes || {};
    if (attrs.id && String(attrs.id).trim() !== '') {
        return attrs.id;
    }
    // 如果id为空，使用通用临时ID（仅用于显示）
    return `temp_${props.rowIndex}_${props.colIndex}`;
});

// 获取API选项
const fetchApiOptions = async () => {
    const attrs = props.col?.attributes || {};
    const apiUrl = attrs.optionsApiSource;
    const parserCode = attrs.optionsApiParser;

    if (!apiUrl || !apiUrl.trim()) {
        apiOptions.value = [];
        apiError.value = '';
        return;
    }

    isLoadingApi.value = true;
    apiError.value = '';

    try {
        // 使用外部API请求函数
        const { externalApiRequest, parseApiResponse } = await import('@/libs/externalApi');

        const response = await externalApiRequest({
            url: apiUrl.trim(),
            method: 'GET'
        });

        if (response.error) {
            throw new Error(response.message || '获取数据失败');
        }

        // 使用解析器解析API响应
        const parsedOptions = parseApiResponse(response, parserCode);

        apiOptions.value = parsedOptions;
        apiError.value = '';
    } catch (error) {
        console.error('Failed to fetch API options:', error);
        apiError.value = error instanceof Error ? error.message : '获取数据失败';
        apiOptions.value = [];
    } finally {
        isLoadingApi.value = false;
    }
};

// radio option click handler
const onClickRadioOption = (option) => {
    const fieldId = safeFieldId.value;
    if (props.formData && props.formData[fieldId] === option) {
        // cancel selection
        emit('update:formData', fieldId, "");
    } else {
        emit('update:formData', fieldId, option);
    }
};

// 监听选项配置变化
watch(() => props.col?.attributes?.optionsSource, (newSource) => {
    if (newSource === 'api') {
        fetchApiOptions();
    }
});

watch(() => props.col?.attributes?.optionsApiSource, () => {
    if (props.col?.attributes?.optionsSource === 'api') {
        fetchApiOptions();
    }
});

watch(() => props.col?.attributes?.optionsApiParser, () => {
    if (props.col?.attributes?.optionsSource === 'api') {
        fetchApiOptions();
    }
});

// 组件挂载时检查是否需要获取API选项
onMounted(() => {
    const attrs = props.col?.attributes || {};
    if (attrs.optionsSource === 'api' && attrs.optionsApiSource && attrs.optionsApiSource.trim()) {
        fetchApiOptions();
    }
});

// 监听文本内容变化，通知父组件刷新行高
watch(() => props.col?.attributes?.text, () => {
    console.log('props.col?.attributes?.text changed:', props.col?.attributes?.text);
    // 只在 cell-text 区域才触发
    if (props.col?.attributes?.type === 'text') {
        // nextTick 避免DOM未更新
        setTimeout(() => {
            emit('cell-content-change');
        }, 10);
    }
});

// 事件透传
</script>

<style lang="less" scoped>
.cell-form {
    padding: 0px 4px;

    &.system-field {
        position: relative;
        border: 1px solid #e6a23c;
        border-radius: 4px;
        background-color: rgba(230, 162, 60, 0.05);

        &::before {
            content: "系统";
            position: absolute;
            top: -8px;
            left: 8px;
            background-color: #e6a23c;
            color: white;
            font-size: 10px;
            padding: 2px 4px;
            border-radius: 2px;
            z-index: 1;
        }
    }

    .design-overlay {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background-color: transparent;
        pointer-events: auto;
        z-index: 10;
    }
}

.cell-text {
    padding: 0px 4px;
}

.ng-option {
    color: #f56c6c !important; // Red color for NG option
}

.ng-warning {
    background-color: #fef0f0 !important; // Light red background
    border-radius: 4px !important; // Rounded corners
}

.el-radio {
    margin-right: 10px;
}
</style>