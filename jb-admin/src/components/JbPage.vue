<template>
  <section class="jb-page" :class="{ panels }">
    <header class="jb-page__header">
      <h1>{{ title }}</h1>
      <div v-if="$slots.actions" class="jb-page__actions"><slot name="actions" /></div>
    </header>
    <div class="jb-page__body"><slot /></div>
  </section>
</template>

<script setup lang="ts">
defineProps<{ title: string; panels?: boolean }>()
</script>

<style scoped>
.jb-page { display:flex; flex-direction:column; height:100%; min-width:0; min-height:0; padding:var(--page-gutter); gap:10px; font:var(--workspace-text)/var(--workspace-leading) var(--ui-font); background:var(--el-bg-color-page); }
.jb-page__header, .jb-page__actions { display:flex; align-items:center; gap:7px; }
.jb-page__header { flex:none; justify-content:space-between; flex-wrap:wrap; }
h1 { margin:0; font-size:var(--workspace-title); font-weight:650; line-height:1.35; overflow-wrap:anywhere; }
.jb-page__actions :deep(.el-button + .el-button) { margin:0; }
.jb-page__body { flex:1; min-width:0; min-height:0; overflow:auto; background:var(--el-bg-color); border:1px solid var(--el-border-color-light); border-radius:var(--panel-radius); box-shadow:var(--surface-shadow); }
.panels .jb-page__body { border:0; box-shadow:none; background:transparent; border-radius:0; }
.jb-page__body > :deep([role=alert]), .jb-page__body > :deep([role=status]) { padding:12px; }
</style>
