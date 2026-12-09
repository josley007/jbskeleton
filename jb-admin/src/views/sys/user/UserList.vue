<template>
    <JbPage :title="title">
            <fs-crud ref="crudRef" v-bind="crudBinding">
            </fs-crud>
  </JbPage>
</template>
  
<script setup lang="ts">
import JbPage from "@/components/JbPage.vue";
import { ref, onMounted } from "vue";
import { usePageStore } from "@/stores/page";
import { useFs } from "@fast-crud/fast-crud";
import createCrudOptions from "./crud";
import { useRouter } from "vue-router";

const router = useRouter();

const pageStore = usePageStore();

const title = ref("用户管理");

const context: any = {
    router,
};

const { crudRef, crudBinding, crudExpose } = useFs({ createCrudOptions, context });

// 你可以调用此方法，重新初始化crud配置
// resetCrudOptions(options);

onMounted(() => {
    crudExpose.doRefresh();
});
</script>
