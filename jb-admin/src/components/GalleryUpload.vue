<template>
  <div class="gallery">
    <!-- switch display mode -->
    <el-radio-group v-model="displayMode" size="small" v-if="gallery.length && !display">
      <el-radio-button label="box"
        ><el-icon> <Menu /> </el-icon
      ></el-radio-button>
      <el-radio-button label="list"
        ><el-icon> <List /> </el-icon
      ></el-radio-button>
    </el-radio-group>
    <div class="box-container" v-if="displayMode === 'box'">
      <div class="boxed" v-for="(item, index) in gallery" :key="item.uuid">
        <el-image
          class="img"
          :src="`${baseUrl}/public/${item.url}`"
          fit="contain"
          :preview-src-list="previewList"
          :initial-index="index"
          :lazy="true"
        >
          <template #error>
            <div
              @click="downloadItem(item)"
              v-if="item.url"
              style="font-size: 12px; word-break: break-all"
            >
              {{ item.url }}
            </div>
            <div v-else style="font-size: 12px; word-break: break-all">上传失败</div>
          </template>
        </el-image>
        <!-- delete -->
        <el-icon
          v-if="editable && allowDelete && isSelfCreated(item)"
          class="delete"
          @click="handleDelete(index)"
        >
          <Delete />
        </el-icon>
        <div class="info">
          <div class="creator">{{ item.creatorName || "" }}</div>
          <div class="timestamp">
            {{ item.createdAt ? dayjs(item.createdAt).format("YY/MM/DD HH:mm") : "" }}
          </div>
        </div>
        <div class="title" v-if="item.name">{{ item.name }}</div>
      </div>
      <div class="no-data" v-if="!gallery.length && !editable">
        <el-tag type="info">未上传</el-tag>
      </div>
      <!-- upload -->
      <el-upload
        class="upload-demo"
        ref="upload"
        :action="`${baseUrl}/file?isImg=false`"
        :headers="{ Authorization: `Bearer ${token}` }"
        multiple
        :limit="9"
        list-type="picture-card"
        accept="image/*"
        :on-success="handleSuccess"
        :on-error="handleError"
        v-if="editable"
      >
        <el-icon>
          <svg
            t="1628588980849"
            class="icon"
            viewBox="0 0 1024 1024"
            version="1.1"
            xmlns="http://www.w3.org/2000/svg"
            p-id="1116"
            width="32"
            height="32"
          >
            <path
              d="M512 0C229.2224 0 0 229.2224 0 512s229.2224 512 512 512 512-229.2224 512-512S794.7776 0 512 0z m0 960C264.704 960 64 759.296 64 512S264.704 64 512 64s448 200.704 448 448-200.704 448-448 448z"
              fill="#8a8a8a"
              p-id="1117"
            ></path>
            <path
              d="M512 256c-17.664 0-32 14.336-32 32v192H288c-17.664 0-32 14.336-32 32s14.336 32 32 32h192v192c0 17.664 14.336 32 32 32s32-14.336 32-32V544h192c17.664 0 32-14.336 32-32s-14.336-32-32-32H544V288c0-17.664-14.336-32-32-32z"
              fill="#8a8a8a"
              p-id="1118"
            ></path>
          </svg>
        </el-icon>
      </el-upload>
    </div>
    <div class="list-container" v-else>
      <div class="row" v-for="(item, index) in gallery" :key="item.uuid">
        <el-image
          class="img"
          :src="`${baseUrl}/public/${item.url}`"
          fit="cover"
          :preview-src-list="previewList"
          :initial-index="index"
          :lazy="true"
        >
          <template #error>
            <div
              @click="downloadItem(item)"
              v-if="item.url"
              style="font-size: 12px; word-break: break-all"
            >
              {{ item.url }}
            </div>
            <div v-else style="font-size: 12px; word-break: break-all">上传失败</div>
          </template>
        </el-image>
        <div class="content">
          <div class="content-item">
            <div class="title">{{ item.name }}</div>
            <el-button
              class="delete"
              v-if="editable && allowDelete"
              type="danger"
              text
              @click="handleDelete(index)"
              >删除</el-button
            >
          </div>
          <div class="content-item">
            <div class="creator">{{ item.creatorName || "" }}</div>
            <div class="timestamp">
              {{ item.createdAt ? dayjs(item.createdAt).format("YY/MM/DD HH:mm") : "" }}
            </div>
          </div>
        </div>
      </div>
      <!-- upload -->
      <el-upload
        class="upload-demo"
        ref="upload"
        :action="`${baseUrl}/file`"
        multiple
        :limit="9"
        :accept="accept"
        :on-success="handleSuccess"
        :on-error="handleError"
        v-if="editable"
      >
        <el-button size="small" type="primary">点击上传</el-button>
      </el-upload>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from "vue";

import request from "@/plugin/request";
import { ElMessageBox } from "element-plus";

import { useUserStore } from "@/stores/user";

import dayjs from "dayjs";

const userStore = useUserStore();

const name = computed(() => userStore.userInfo.name);
const username = computed(() => userStore.userInfo.username);
const userId = computed(() => userStore.userInfo._id);

const baseUrl = import.meta.env.VITE_APP_BASE_API as string;

const emit = defineEmits(["update:gallery", "updated"]);

const previewList = computed(() => {
  return props.gallery.map((item) => `${baseUrl}/public/${item.url}`);
});

const displayMode = ref("box");

onMounted(() => {
  if (props.display) {
    displayMode.value = props.display;
  }
});

type GalleryItem = {
  uuid: string;
  name?: string;
  url: string;
  creatorId: string;
  creatorUsername: string;
  creatorName: string;
  createdAt: string;
};

type GalleryList = GalleryItem[];

const upload = ref();

const props = defineProps({
  taskId: {
    type: String,
    default: "",
  },
  display: {
    type: String,
    default: "",
  },
  field: {
    type: String,
    default: "",
  },
  gallery: {
    default: () => [] as GalleryList,
  },
  editable: {
    type: Boolean,
    default: false,
  },
  modelUrl: {
    type: String,
    default: "/task",
  },
  allowDelete: {
    type: Boolean,
    default: true,
  },
  defaultTitle: {
    type: String,
    default: "",
  },
  accept: {
    type: String,
    default: "image/*",
  },
});

const token = computed(() => userStore.token);

function genUUID() {
  const text = "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0,
      v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
  return text;
}

const handleSuccess = (res: any) => {
  // get input as name from prompt
  ElMessageBox.prompt("请输入附件名称", "提示", {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    inputPlaceholder: `默认附件名称：${props.defaultTitle || "附件"}`,
  })
    .then(({ value }) => {
      const item = {
        uuid: genUUID(),
        name: value || props.defaultTitle || "附件",
        url: res.data,
        creatorId: userId.value,
        creatorUsername: username.value,
        creatorName: name.value,
        createdAt: new Date(),
      };
      logAction({
        title: "上传附件",
        content: `上传附件 ${item.name}`,
        detail: "上传附件",
        action: "上传附件",
        modelId: props.taskId,
        data: item,
      });
      request({
        url: props.modelUrl,
        method: "put",
        data: {
          _id: props.taskId,
          [props.field]: [...props.gallery, item],
        },
      })
        .then((res) => {
          emit("update:gallery", res[props.field]);
          emit("updated");
          //   remove file from upload
        })
        .finally(() => {
          upload.value.clearFiles();
        });
    })
    .catch(() => {
      upload.value.clearFiles();
    });
};

const isSelfCreated = (item: GalleryItem) => {
  return item.creatorId === userId.value;
};

const handleDelete = (index: number) => {
  ElMessageBox.confirm("确定删除该图片吗？", "提示", {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "warning",
  })
    .then(() => {
      const attachmentItem = JSON.parse(JSON.stringify(props.gallery[index]));
      logAction({
        title: "删除附件",
        content: `删除附件 ${attachmentItem.name || attachmentItem.uuid}`,
        detail: "删除附件",
        action: "删除附件",
        modelId: props.taskId,
        data: attachmentItem,
      });
      const data = props.gallery.filter((item, i) => i !== index);
      request({
        url: props.modelUrl,
        method: "put",
        data: {
          _id: props.taskId,
          [props.field]: data,
        },
      }).then((res) => {
        emit("update:gallery", res[props.field]);
      });
    })
    .catch(() => {});
};

const handleError = (err: any) => {
  console.log(err);
};

const logAction = ({
  title,
  content,
  detail,
  action,
  modelId,
  data,
}: {
  title: string;
  content: string;
  detail: string;
  action: string;
  modelId: string;
  data: any;
}) => {
  request({
    url: "/log",
    method: "post",
    data: {
      title,
      content,
      detail,
      action,
      model: "task",
      modelName: "任务",
      modelId,
      data,
      auth: 1,
      user: userId.value,
    },
  });
};

function downloadItem(item: GalleryItem) {
  const url = `${baseUrl}/public/${item.url}`;
  window.open(url);
}
</script>

<style scoped lang="less">
.gallery {
  display: flex;
  flex-direction: column;

  .no-data {
    margin-bottom: 10px;
  }

  .box-container {
    display: flex;
    flex-wrap: wrap;
    margin-top: 10px;
  }

  .boxed {
    width: 145px;
    height: 145px;
    margin-right: 10px;
    margin-bottom: 10px;
    border: 1px solid #c0c0c0;
    border-radius: 5px;
    box-sizing: border-box;
    padding: 10px;
    overflow: hidden;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;
    transition: all 0.5s;

    &:hover {
      border-color: #409eff;
      box-shadow: 0 0 4px 0 #409eff;

      .delete {
        z-index: 1;
      }
    }

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .delete {
      position: absolute;
      top: 4px;
      right: 5px;
      color: #fff;
      border-radius: 50%;
      padding: 2px;
      background-color: rgba(0, 0, 0, 0.2);
      cursor: pointer;
      z-index: -1;
      transition: background-color 0.5s;

      &:hover {
        background-color: #f5222d;
      }
    }

    .info {
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      background-color: rgba(0, 0, 0, 0.4);
      color: #fff;
      padding: 5px;
      display: flex;
      justify-content: space-between;

      .creator {
        font-size: 12px;
      }

      .timestamp {
        font-size: 12px;
      }
    }

    .title {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      background-color: rgba(0, 0, 0, 0.4);
      color: #fff;
      font-size: 12px;
      overflow: hidden;
      padding: 5px 25px 5px 5px;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-weight: bold;
    }
  }

  .list-container {
    .row {
      display: flex;
      align-items: center;
      margin-bottom: 10px;
      width: 100%;
      max-width: 300px;
      margin-top: 10px;
      border: 1px solid #d8d8d8;
      border-radius: 5px;
      padding: 4px;
      box-sizing: border-box;
      transition: all 0.5s;

      &:hover {
        border-color: #409eff;
        box-shadow: 0 0 4px 0 #409eff;

        .content {
          .content-item {
            .delete {
              opacity: 1;
            }
          }
        }
      }

      .img {
        width: 60px;
        height: 60px;
        object-fit: cover;
        margin-right: 10px;
        border-radius: 5px;
      }

      .content {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        height: 60px;
        flex: 1;

        .content-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 5px;

          .title {
            font-size: 14px;
            font-weight: bold;
            overflow: hidden;
            height: 35px;
            text-overflow: ellipsis;
            line-clamp: 2;
          }

          .delete {
            opacity: 0;
            transition: opacity 0.5s;
          }

          .creator {
            font-size: 12px;
          }

          .timestamp {
            font-size: 12px;
          }
        }
      }
    }
  }
}
</style>
