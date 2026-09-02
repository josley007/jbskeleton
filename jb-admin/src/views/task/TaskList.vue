<template>
  <div class="view task-view">
    <div class="card">
      <div class="card-title">{{ title }}</div>
      <fs-crud ref="crudRef" v-bind="crudBinding">
        <template #actionbar-left>
          <el-button
            type="primary"
            v-if="type === 'all' || type !== 'return'"
            @click="addNew('delivery')"
            >创建发货</el-button
          >
        </template>
      </fs-crud>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from "vue";
import { usePageStore } from "@/stores/page";
import { useCommonStore } from "@/stores/common";
import { useFs } from "@fast-crud/fast-crud";
import createCrudOptions from "./crud";
import { useRouter } from "vue-router";

const router = useRouter();

const pageStore = usePageStore();

const commonStore = useCommonStore();

const props = defineProps({
  type: {
    type: String,
    default: "all",
  },
});

const title = ref("全部任务");

const context: any = {
  router,
  type: props.type === "all" ? "" : props.type,
};

const { crudRef, crudBinding, crudExpose } = useFs({ createCrudOptions, context });

// 你可以调用此方法，重新初始化crud配置
// resetCrudOptions(options);

function addNew(type: string) {
  commonStore.newTaskType = type;
  router.push("/task/new");
}

onMounted(() => {
  if (props.type === "delivery") title.value = "发货任务";
  if (props.type === "return") title.value = "退货任务";
  pageStore.setTitle({ title: title.value });
  crudExpose.doRefresh();
});
</script>

<style scoped lang="less">
.task-view {
  width: 100%;
  height: 100%;

  .card {
    height: 100%;
  }
}
</style>
