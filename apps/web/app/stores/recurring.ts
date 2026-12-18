import { defineStore } from 'pinia';
import type {
  ApiError,
  CreateRecurringRulePayload,
  RecurringRule,
  RecurringRuleListResponse,
  UpdateRecurringRulePayload,
} from '~/types';

export const useRecurringStore = defineStore('recurring', () => {
  const api = useApi();

  const rules = ref<RecurringRule[]>([]);
  const monthlyIncomeTotal = ref(0);
  const monthlyExpenseTotal = ref(0);
  const loading = ref(false);
  const error = ref<ApiError | null>(null);

  async function fetchRules() {
    loading.value = true;
    error.value = null;

    const { data, error: apiError } = await api.get<RecurringRuleListResponse>(
      '/api/v1/recurring',
    );

    loading.value = false;

    if (apiError) {
      error.value = apiError;
      return { data: null, error: apiError };
    }

    if (data) {
      rules.value = data.items;
      monthlyIncomeTotal.value = data.monthlyIncomeTotal;
      monthlyExpenseTotal.value = data.monthlyExpenseTotal;
    }

    return { data, error: null };
  }

  async function createRule(dto: CreateRecurringRulePayload) {
    error.value = null;

    const { data, error: apiError } = await api.post<RecurringRule>(
      '/api/v1/recurring',
      dto,
    );

    if (apiError) {
      error.value = apiError;
      return { data: null, error: apiError };
    }

    const transactionStore = useTransactionStore();
    await Promise.all([fetchRules(), transactionStore.refreshActive()]);

    return { data, error: null };
  }

  async function updateRule(id: string, dto: UpdateRecurringRulePayload) {
    error.value = null;

    const { data, error: apiError } = await api.patch<RecurringRule>(
      `/api/v1/recurring/${id}`,
      dto,
    );

    if (apiError) {
      error.value = apiError;
      return { data: null, error: apiError };
    }

    await fetchRules();
    return { data, error: null };
  }

  async function deleteRule(id: string) {
    error.value = null;

    const { error: apiError } = await api.del(`/api/v1/recurring/${id}`);

    if (apiError) {
      error.value = apiError;
      return { success: false, error: apiError };
    }

    await fetchRules();
    return { success: true, error: null };
  }

  return {
    rules,
    monthlyIncomeTotal,
    monthlyExpenseTotal,
    loading,
    error,
    fetchRules,
    createRule,
    updateRule,
    deleteRule,
  };
});
