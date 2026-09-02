import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
import request from '@/plugin/request';
import type { Account } from '@/types/document';

// define type
type DictItem = {
    type: string;
    label: string;
    value: string;
    sort: number;
    remark: string;
    disabled: boolean;
    [key: string]: any;
}

export const useDictStore = defineStore("dict", () => {
    const dicts = ref<DictItem[]>([]);
    const accounts = ref<Account[]>([]);

    async function fetchAccounts() {
        return request({url: '/account', params: { pageSize: 10000 }}).then((res: any) => {
            accounts.value = res.items;
            return res.items;
        })
    }

    async function fetchDictionary() {
        return request({url: '/dict'}).then((res: any) => {
            dicts.value = res;
            return res;
        })
    }

    function initValues() {
        fetchAccounts();
        fetchDictionary();
    }

    function getDict(type: string) {
        return dicts.value.filter((item) => item.type === type);
    }

    function getDictLabel(value: string, type?: string) {
        const item = dicts.value.find((item) => item.value === value && (!type || item.type === type));
        return item ? item.label : value;
    }

    function getTaskTypeLabel(value: string) {
        const typs = [{ value: 'delivery', label: '发货' },
        { value: 'return', label: '退货' },
        { value: 'pickup', label: '自提' }]
        const item = typs.find((item) => item.value === value);
        return item ? item.label : value;
    }

    function getAccountLabel(value: string) {
        const item = accounts.value.find((item) => item._id === value);
        return item ? item.name || item.username : value;
    }

    function getAccount(value: string) {
        return accounts.value.find((item) => item._id === value);
    }

    return {
        dicts,
        accounts,
        fetchAccounts,
        fetchDictionary,
        initValues,
        getDict,
        getDictLabel,
        getTaskTypeLabel,
        getAccountLabel,
        getAccount,
    }
});