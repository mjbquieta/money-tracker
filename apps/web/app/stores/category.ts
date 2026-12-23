import { defineStore } from 'pinia';
import type {
  ApiError,
  Category,
  CreateCategoryPayload,
  TransactionType,
  UpdateCategoryPayload,
} from '~/types';

function sortCategories(list: Category[]): Category[] {
  return [...list].sort((a, b) => a.name.localeCompare(b.name));
}

export const useCategoryStore = defineStore('category', () => {
  const api = useApi();

  const categories = ref<Category[]>([]);
  const loading = ref(false);
  const error = ref<ApiError | null>(null);

  const expenseCategories = computed(() =>
    categories.value.filter((c) => c.type === 'EXPENSE'),
  );

  const incomeCategories = computed(() =>
    categories.value.filter((c) => c.type === 'INCOME'),
  );

  const parentExpenseCategories = computed(() =>
    categories.value.filter((c) => c.type === 'EXPENSE' && !c.parentId),
  );

  const parentIncomeCategories = computed(() =>
    categories.value.filter((c) => c.type === 'INCOME' && !c.parentId),
  );

  function getCategoryById(id: string): Category | undefined {
    return categories.value.find((c) => c.id === id);
  }

  function getSubcategories(parentId: string): Category[] {
    return categories.value.filter((c) => c.parentId === parentId);
  }

  function getRootCategoryId(id: string): string | null {
    const category = getCategoryById(id);
    if (!category) {
      return null;
    }
    return category.parentId ?? category.id;
  }

  async function fetchCategories(type?: TransactionType) {
    loading.value = true;
    error.value = null;

    const query = type ? `?type=${encodeURIComponent(type)}` : '';
    const { data, error: apiError } = await api.get<Category[]>(
      `/api/v1/categories${query}`,
    );

    loading.value = false;

    if (apiError) {
      error.value = apiError;
      return { data: null, error: apiError };
    }

    if (data) {
      if (type) {
        const others = categories.value.filter((c) => c.type !== type);
        categories.value = sortCategories([...others, ...data]);
      } else {
        categories.value = sortCategories(data);
      }
    }

    return { data, error: null };
  }

  async function createCategory(dto: CreateCategoryPayload) {
    error.value = null;

    const { data, error: apiError } = await api.post<Category>(
      '/api/v1/categories',
      dto,
    );

    if (apiError) {
      error.value = apiError;
      return { data: null, error: apiError };
    }

    if (data) {
      const existingIdx = categories.value.findIndex((c) => c.id === data.id);
      if (existingIdx >= 0) {
        const next = [...categories.value];
        next[existingIdx] = data;
        categories.value = sortCategories(next);
      } else {
        categories.value = sortCategories([...categories.value, data]);
      }
    }

    await useTransactionStore().refreshActive();

    return { data, error: null };
  }

  async function updateCategory(id: string, dto: UpdateCategoryPayload) {
    error.value = null;

    const { data, error: apiError } = await api.patch<Category>(
      `/api/v1/categories/${id}`,
      dto,
    );

    if (apiError) {
      error.value = apiError;
      return { data: null, error: apiError };
    }

    if (data) {
      const idx = categories.value.findIndex((c) => c.id === id);
      if (idx >= 0) {
        const next = [...categories.value];
        next[idx] = data;
        categories.value = sortCategories(next);
      } else {
        categories.value = sortCategories([...categories.value, data]);
      }
    }

    await useTransactionStore().refreshActive();

    return { data, error: null };
  }

  async function deleteCategory(id: string) {
    error.value = null;

    const { error: apiError } = await api.del(`/api/v1/categories/${id}`);

    if (apiError) {
      error.value = apiError;
      return { success: false, error: apiError };
    }

    categories.value = categories.value.filter((c) => c.id !== id);
    await useTransactionStore().refreshActive();

    return { success: true, error: null };
  }

  return {
    categories,
    expenseCategories,
    incomeCategories,
    parentExpenseCategories,
    parentIncomeCategories,
    loading,
    error,
    getCategoryById,
    getSubcategories,
    getRootCategoryId,
    fetchCategories,
    createCategory,
    updateCategory,
    deleteCategory,
  };
});
