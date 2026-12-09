<script lang="ts">
import MarkdownIt from 'markdown-it'
const markdown = new MarkdownIt({ html: false, breaks: true })
markdown.renderer.rules.image = (tokens, index) => markdown.utils.escapeHtml(tokens[index].content)
</script>
<script setup lang="ts">
import { computed } from 'vue'
const props = defineProps<{ text: string }>()
const formatted = computed(() => markdown.render(props.text))
</script>
<template><div class="reply" v-html="formatted" /></template>
<style scoped>
.reply { overflow-wrap:anywhere; line-height:1.65; }
.reply :deep(p + p), .reply :deep(ul), .reply :deep(ol), .reply :deep(pre) { margin:5px 0; }
.reply :deep(ul), .reply :deep(ol) { padding-left:1.6em; }
.reply :deep(strong) { font-weight:650; }
.reply :deep(h1), .reply :deep(h2), .reply :deep(h3) { font-size:14px; font-weight:650; margin:7px 0 3px; }
.reply :deep(pre) { overflow-x:auto; padding:9px; border-radius:8px; background:var(--el-fill-color-light); white-space:pre; }
.reply :deep(table) { display:block; overflow:auto; border-collapse:collapse; }
.reply :deep(td), .reply :deep(th) { padding:3px 6px; border:1px solid var(--el-border-color); }
</style>
