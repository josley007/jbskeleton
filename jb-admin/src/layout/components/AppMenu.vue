<template>
  <div class="app_menu">
    <el-badge
      :value="unreadCount"
      :hidden="!unreadCount"
      class="notify-badge"
    >
      <button class="notify" aria-label="通知" @click="openNotification"><el-icon><Bell /></el-icon></button>
    </el-badge>

    <div class="user-nickname">{{ userInfo.name }}</div>
    <el-dropdown trigger="click">
      <button class="dropdown" aria-label="账号菜单">
        <span class="user-avatar ml-10">
          <span class="user-avatar-name">
            {{ userInfo.name?.[0] || '·' }}
          </span>
        </span>
      </button>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item @click="changeUserPwd">修改密码</el-dropdown-item>
          <el-dropdown-item divided @click="logoutBtn">退出登录</el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>

    <NotificationDrawer ref="notificationDrawer" v-model:unreadCount="unreadCount" />

    <!-- 修改密码对话框 -->
    <el-dialog v-model="pwdDialogVisible" title="修改密码" width="min(420px, 94vw)">
      <el-form :model="pwdForm" label-width="120px" :rules="pwdRules" ref="pwdFormRef">
        <el-form-item label="账号">
          <el-input v-model="pwdForm.username" readonly></el-input>
        </el-form-item>
        <el-form-item label="当前密码" prop="password">
          <el-input
            v-model="pwdForm.password"
            type="password"
            placeholder="请输入当前密码"
          ></el-input>
        </el-form-item>
        <el-form-item label="新密码" prop="newPassword">
          <el-input
            v-model="pwdForm.newPassword"
            type="password"
            placeholder="请输入新密码"
          ></el-input>
        </el-form-item>
        <el-form-item label="确认新密码" prop="confirmPassword">
          <el-input
            v-model="pwdForm.confirmPassword"
            type="password"
            placeholder="请再次输入新密码"
          ></el-input>
        </el-form-item>
      </el-form>
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="pwdDialogVisible = false">取消</el-button>
          <el-button type="primary" @click="submitChangePassword">确定</el-button>
        </span>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { Bell } from '@element-plus/icons-vue'
import { useUserStore } from '@/stores/user'
import request from '@/plugin/request'
import { ElMessage, ElMessageBox } from 'element-plus'
import NotificationDrawer from '@/components/NotificationDrawer.vue'

const userStore = useUserStore();


const notificationDrawer = ref<InstanceType<typeof NotificationDrawer> | null>(null)
const unreadCount = ref(0)

function openNotification() {
    notificationDrawer.value?.open()
}

const userInfo = computed(() => userStore.userInfo || {});
// 修改密码对话框相关数据和方法
const pwdDialogVisible = ref(false)
const pwdFormRef = ref()
const pwdForm = ref({
    username: '',
    password: '',
    newPassword: '',
    confirmPassword: ''
})

const validateConfirmPassword = (rule: any, value: any, callback: any) => {
    if (value === '') {
        callback(new Error('请再次输入新密码'))
    } else if (value !== pwdForm.value.newPassword) {
        callback(new Error('两次输入密码不一致'))
    } else {
        callback()
    }
}

const pwdRules = {
    password: [{ required: true, message: '请输入当前密码', trigger: 'blur' }],
    newPassword: [{ required: true, message: '请输入新密码', trigger: 'blur' }],
    confirmPassword: [
        { required: true, message: '请再次输入新密码', trigger: 'blur' },
        { validator: validateConfirmPassword, trigger: 'blur' }
    ]
}

function changeUserPwd() {
    // 后端按 token 里的用户改密码，账号只作展示
    pwdForm.value = {
        username: userStore.userInfo?.username || userStore.username || '',
        password: '',
        newPassword: '',
        confirmPassword: ''
    }
    pwdDialogVisible.value = true
}
function submitChangePassword() {
    pwdFormRef.value.validate((valid: any) => {
        if (valid) {
            // 之前调的是 /insResetPWD，后端根本没有这个接口，改密码必然失败
            request({
                url: '/changePWD',
                method: 'post',
                data: {
                    currentPassword: pwdForm.value.password,
                    newPassword: pwdForm.value.newPassword
                }
            }).then(() => {
                ElMessage.success('密码修改成功')
                pwdDialogVisible.value = false
            }).catch(err => {
                ElMessage.error(err.message || '修改密码失败')
            })
        }
    })
}

function logoutBtn() {
    ElMessageBox.confirm(
        '确认退出登录吗？',
        '提示',
        {
            confirmButtonText: '确定',
            cancelButtonText: '取消',
            type: 'warning',
        },
    ).then(() => {
        userStore.requestLogout();
        window.location.href = '/';
    }).catch(() => {
        console.log('cancel');
    });
}

</script>

<style scoped>
.app_menu { display:flex; align-items:center; gap:9px; }
.notify, .dropdown { display:grid; place-items:center; border:0; padding:0; cursor:pointer; border-radius:9px; color:var(--rail-text); background:transparent; }
.notify { width:30px; height:30px; font-size:17px; }
.notify:hover { background:var(--el-fill-color-light); }
.user-nickname { font-size:12px; color:var(--el-text-color-secondary); }
.user-avatar { display:grid; place-items:center; width:28px; height:28px; margin:0; border-radius:50%; color:var(--rail-active); background:var(--el-color-primary-light-9); }
@media(max-width:760px) { .user-nickname { display:none; } }
</style>
