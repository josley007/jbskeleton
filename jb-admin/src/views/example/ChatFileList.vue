<template>
  <div class="file-list">
    <ChatFile v-for="file in files" :key="[session,version,file.name].join('/')" :session="session" :file="file" />
  </div>
</template>
<script setup lang="ts">
import ChatFile from './ChatFile.vue'
import type { WorkspaceFile } from './chatFiles'
defineProps<{session:string;version:number;files:WorkspaceFile[]}>()
</script>
<style scoped>
.file-list { display:grid; align-content:start; gap:6px; overflow-y:auto; overscroll-behavior:contain; min-height:0; padding:10px; scrollbar-width:thin; }
.file-list :deep(.file-card) { width:100%; min-width:0; max-width:none; }
</style>
