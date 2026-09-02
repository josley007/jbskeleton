import { defineStore } from "pinia";
import { ref } from 'vue';

export const useCommonStore = defineStore("common", () => {
    const newTaskType = ref('delivery');

    return { newTaskType }
});