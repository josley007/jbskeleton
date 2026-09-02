import { defineStore } from 'pinia';
import { ref } from 'vue';
import util from '@/libs/util';
import { ElMessage } from 'element-plus';
import request from '@/plugin/request';
import router from '@/router';
import { useDictStore } from './dict';

export interface User {
    token: string;
    username: string;
    _id: string;
    name: string;
    role: object;
    [key: string]: any;
}

export const useUserStore = defineStore("user", () => {
    const token = ref("");
    const username = ref("");
    const roles = ref("");
    const permissions = ref("");
    const userId = ref("");
    const userInfo = ref<User>({
        token: "",
        username: "ghost",
        _id: "ghost",
        name: "",
        role: {},
    });

    async function requestLogin(uname: string, pwd: string) {
        const isMock = import.meta.env.VITE_APP_MOCK;
        // mock login data
        let ret;
        if (isMock && uname === 'admin' && pwd === '123456') {
            ret = {
                token: "1234567890",
                _id: "1234567890",
                username: "ghost",
                name: "ghost",
                roles: "admin",
                permissions: "admin",
            }
        } else {
            ret = await request({
                url: '/login',
                method: 'post',
                data: {
                    username: uname,
                    password: pwd,
                }
            });
        }
        token.value = ret.token as string;
        userId.value = ret._id as string;
        username.value = ret.username as string;
        roles.value = ret.roles as string;
        permissions.value = ret.permissions as string;
        userInfo.value = ret as unknown as User;

        util.cookies.set('token', token.value);
        util.cookies.set('userId', userId.value);
        util.cookies.set('username', username.value);
        util.cookies.set('roles', roles.value);
        util.cookies.set('permissions', permissions.value);
        util.cookies.set('userInfo', JSON.stringify(userInfo.value));

        if (isMock) {
            ElMessage.success("登录成功 (模拟数据)");
        } else {
            useDictStore().initValues();
        }

        // route param
        const { redirect } = router.currentRoute.value.query;
        const route = redirect as string || '/';
        router.replace(route);
    }

    function requestLogout() {
        token.value = "";
        username.value = "";
        roles.value = "";
        permissions.value = "";
        userInfo.value = {
            token: "",
            username: "ghost",
            _id: "ghost",
            name: "",
            role: {},
        }

        util.cookies.remove('token');
        util.cookies.remove('userId');
        util.cookies.remove('username');
        util.cookies.remove('roles');
        util.cookies.remove('permissions');
        util.cookies.remove('userInfo');

        router.replace('/login')
    }

    function load() {
        const isMock = import.meta.env.VITE_APP_MOCK;
        try {
            token.value = util.cookies.get('token') || '';
            userId.value = util.cookies.get('userId') || '';
            username.value = util.cookies.get('username') || '';
            roles.value = util.cookies.get('roles') || '';
            permissions.value = util.cookies.get('permissions') || '';
            
            if (!token.value) {
                requestLogout();
                return;
            }
            const userStr = util.cookies.get('userInfo');
            if (userStr) {
                userInfo.value = JSON.parse(userStr as string);
                if (isMock) {
                    console.log('load user from cookies (模拟数据)');
                } else {
                    useDictStore().initValues();
                }
            } else {
                requestLogout()
            }
        } catch (error) {
            console.log('load user error');
            console.log(error);
            requestLogout();
        }
    }

    return { token, username, roles, permissions, userInfo, requestLogin, requestLogout, load };
});