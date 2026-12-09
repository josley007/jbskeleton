<template>
  <main class="login-page"><section class="login-panel">
    <div class="login-brand"><span><el-icon><Grid /></el-icon></span>{{ title }}</div>
    <h1>账号登录</h1>
            <el-form ref="loginForm" :rules="rules" :model="formLogin" label-position="top" size="default">
              <el-form-item prop="username" label="用户名">
                <el-input
                  type="text"
                  v-model="formLogin.username"
                  placeholder="用户名"
                  :prefix-icon="User"
                  class="custom-input"
                />
              </el-form-item>
              <el-form-item prop="password" label="密码">
                <el-input
                  type="password"
                  show-password
                  v-model="formLogin.password"
                  :prefix-icon="CreditCard"
                  @keyup.enter="submit"
                  placeholder="密码"
                  class="custom-input"
                />
              </el-form-item>
              <el-form-item>
                <el-button
                  @click="submit"
                  type="primary"
                  class="login-button"
                  :loading="loading"
                >
                  登录
                </el-button>
              </el-form-item>
            </el-form>
  </section></main>
</template>

<script setup lang="ts">
import { ref, onMounted } from "vue";
import { User, CreditCard, Grid } from "@element-plus/icons-vue";
import { ElMessage, type FormInstance, type FormRules } from "element-plus";
import { useUserStore } from "@/stores/user";

const userStore = useUserStore();
const loading = ref(false);

const title = import.meta.env.VITE_APP_TITLE;

const mock = import.meta.env.VITE_APP_MOCK === "true";

interface RuleForm {
  username: string;
  password: string;
}

const formLogin = ref<RuleForm>({
  username: "",
  password: "",
});

const loginForm = ref<FormInstance>();

const rules = ref<FormRules<RuleForm>>({
  username: [{ required: true, message: "请输入用户名", trigger: "blur" }],
  password: [{ required: true, message: "请输入密码", trigger: "blur" }],
});

function submit() {
  loading.value = true;
  loginForm.value!.validate(async (valid) => {
    if (valid) {
      const username = formLogin.value.username;
      const password = formLogin.value.password;
      try {
        await userStore.requestLogin(username, password);
      } catch (error) {
        console.error(error);
      } finally {
        loading.value = false;
      }
    } else {
      loading.value = false;
    }
  });
}


onMounted(() => {
  if (mock) {
    formLogin.value.username = "admin";
    formLogin.value.password = "123456";
  }
});

</script>
<style scoped>
.login-page {
  height: 100%;
  overflow: auto;
  display: grid;
  place-items: center;
  padding: 13px;
  background: linear-gradient(115deg, var(--el-color-primary-light-9), var(--el-bg-color-page) 60%);
}
.login-panel {
  width: min(410px, 100%);
  padding: clamp(16px, 2vw, 24px);
  border: 1px solid var(--border-color);
  border-radius: 18px;
  background: var(--el-bg-color);
  box-shadow: 0 18px 45px var(--shadow-color);
}
.login-brand {
  display: flex;
  align-items: center;
  gap: 5px;
  font-weight: 600;
  color: var(--el-color-primary);
}
.login-brand span {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: var(--el-color-primary-light-9);
  font-size: 20px;
}
h1 {
  font-size: var(--workspace-title);
  font-weight: 650;
  margin: 13px 0 10px;
}
.login-button {
  width: 100%;
  margin-top: 3px;
  border-radius: 8px;
}
.el-form-item:last-child { margin-bottom:0; }
</style>
