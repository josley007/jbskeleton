<template>
  <div class="view task-view">
    <div class="card header">
      <div class="card-title">
        <span class="name">{{ formatType(data.type) }} - {{ data.uuid }}</span>
        <span class="id">#{{ data.id }}</span>
        <span class="status">{{ formatStatus(data.status) }}</span>
      </div>
    </div>
    <div class="card info mt-20">
      <div class="card-title">基本信息</div>
      <div class="card-content">
        <el-descriptions :column="2">
          <el-descriptions-item label="任务编号">{{ data.uuid }}</el-descriptions-item>
          <el-descriptions-item label="任务类型">{{
            formatType(data.type)
          }}</el-descriptions-item>
          <el-descriptions-item label="任务备注">{{
            data.description
          }}</el-descriptions-item>
          <el-descriptions-item label="任务状态">{{
            formatStatus(data.status)
          }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{
            dayjs(data.createdAt).format("YYYY-MM-DD HH:mm")
          }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{
            dayjs(data.updatedAt).format("YYYY-MM-DD HH:mm")
          }}</el-descriptions-item>
        </el-descriptions>
      </div>
    </div>
    <div class="card detail mt-20">
      <div class="card-title">任务详情</div>
      <div class="card-content">
        <el-descriptions :column="2"> </el-descriptions>
      </div>
    </div>
    <!-- 附件 -->
    <div class="card attachments mt-20">
      <div class="card-title">附件信息</div>
      <div class="card-content">
        <div class="subtitle">照片</div>
        <GalleryUpload
          :taskId="data._id"
          field="attachments"
          v-model:gallery="data.attachments"
          :editable="editable"
        ></GalleryUpload>
      </div>
    </div>
    <div class="flex mt-20">
      <!-- 确认装车 -->
      <el-button size="large" class="" v-if="editable && !logisticsStatus" type="primary"
        >确认装车</el-button
      >
      <!-- 确认送达 -->
      <el-button
        size="large"
        class=""
        type="primary"
        v-if="editable && logisticsStatus === '已装车'"
        >确认送达</el-button
      >
      <!-- 确认签收 -->
      <el-button
        size="large"
        class=""
        type="primary"
        v-if="editable && logisticsStatus === '已送达'"
        >确认签收</el-button
      >
    </div>
  </div>
</template>
<script setup lang="ts">
import { onMounted, ref } from "vue";
import type { Task } from "@/types/document";
import request from "@/plugin/request";
import { usePageStore } from "@/stores/page";
import { useDictStore } from "@/stores/dict";
import dayjs from "dayjs";

import GalleryUpload from "../../components/GalleryUpload.vue";
import { ElMessageBox, ElMessage } from "element-plus";

const baseUrl = import.meta.env.VITE_APP_BASE_API as string;

const dictStore = useDictStore();

const pageStore = usePageStore();

const editable = ref(false);

const logisticsStatuses = ref(["已装车", "已送达", "已签收"]);

const logisticsStatus = ref("");

const props = defineProps({
  id: {
    type: String,
  },
});

const title = ref("任务详情");
const data = ref<Task>({
  title: "",
  type: "delivery",
  status: "drafting",
  description: "",
  attachments: [],
  createdAt: "",
  updatedAt: "",
});

const previewList = ref([[], [], [], []]) as any;

async function getData() {
  const res: any = await request({ url: `/task/${props.id}`, method: "get" });
  data.value = res || {};
  title.value = res.uuid || "任务详情";
  pageStore.setTitle({ title: `任务${title.value}` });
  editable.value = res.status !== "finished";
  previewList.value = [
    data.value.attachments.map((item: any) => `${baseUrl}/public/${item.url}`),
  ];
  logisticsStatus.value = res.logisticsStatus || "";
}

function formatType(type: string) {
  return "未知任务";
}

function formatStatus(status: string) {
  if (status === "drafting") return "新建";
  if (status === "processing") return "进行中";
  if (status === "completed") return "已完成";
  return "未知状态";
}

onMounted(() => {
  getData();
});
</script>

<style lang="less" scoped>
.task-view {
  .header {
    .id {
      color: #999;
      font-size: 14px;
      margin-left: 10px;
    }

    .name {
    }

    .status {
      margin-left: 10px;
      background-color: #f0f0f0;
      font-size: 12px;
      padding: 2px 6px;
      border-radius: 2px;
      color: #999;
      user-select: none;
    }
  }

  .card {
    .subtitle {
      font-size: 14px;
      font-weight: bold;
      margin-top: 10px;
    }

    .gallery {
      display: flex;
      flex-wrap: wrap;

      .item {
        width: 100px;
        height: 100px;
        margin-right: 10px;
        margin-bottom: 10px;
        border: 1px solid #f0f0f0;
        border-radius: 2px;
        overflow: hidden;
        cursor: pointer;

        &:hover {
          border-color: #409eff;
        }

        img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
      }
    }
  }
}
</style>
