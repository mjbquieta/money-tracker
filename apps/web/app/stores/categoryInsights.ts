import { defineStore } from 'pinia';

export const useCategoryInsightsStore = defineStore('categoryInsights', () => {
  const isOpen = ref(false);
  const categoryId = ref<string | null>(null);

  function open(id: string) {
    categoryId.value = id;
    isOpen.value = true;
  }

  function close() {
    isOpen.value = false;
    categoryId.value = null;
  }

  return {
    isOpen,
    categoryId,
    open,
    close,
  };
});
