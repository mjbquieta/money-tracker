import { defineStore } from 'pinia';
import type {
  ApiError,
  CategoryInsights,
  CreateTransactionPayload,
  CsvImportResult,
  ExportTransactionsQuery,
  MonthlySummary,
  Transaction,
  TransactionListResponse,
  TransactionPagination,
  TransactionQuery,
  TransactionSuggestion,
  TransactionTotals,
  TransactionType,
  UpdateTransactionPayload,
} from '~/types';

function buildQueryString(params: Record<string, string | number | undefined | null>): string {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.set(key, String(value));
    }
  }
  const serialized = searchParams.toString();
  return serialized ? `?${serialized}` : '';
}

export const useTransactionStore = defineStore('transaction', () => {
  const api = useApi();

  const summary = ref<MonthlySummary | null>(null);
  const items = ref<Transaction[]>([]);
  const totals = ref<TransactionTotals>({ income: 0, expenses: 0, net: 0 });
  const pagination = ref<TransactionPagination>({
    page: 1,
    limit: 50,
    total: 0,
    hasMore: false,
  });
  const loading = ref(false);
  const summaryLoading = ref(false);
  const error = ref<ApiError | null>(null);
  const mutationVersion = ref(0);

  const lastSummaryMonth = ref<string | null>(null);
  const lastQuery = ref<TransactionQuery | null>(null);

  let summaryRequestId = 0;
  let listRequestId = 0;
  let insightsRequestId = 0;
  let suggestionsRequestId = 0;

  async function fetchSummary(month?: string) {
    const requestId = ++summaryRequestId;
    summaryLoading.value = true;
    error.value = null;

    const query = buildQueryString({ month });
    const { data, error: apiError } = await api.get<MonthlySummary>(
      `/api/v1/transactions/summary${query}`,
    );

    if (requestId !== summaryRequestId) {
      return { data: null, error: null, stale: true };
    }

    summaryLoading.value = false;

    if (apiError) {
      error.value = apiError;
      return { data: null, error: apiError, stale: false };
    }

    if (data) {
      summary.value = data;
      lastSummaryMonth.value = month ?? data.month;
    }

    return { data, error: null, stale: false };
  }

  async function fetchTransactions(query: TransactionQuery = {}, append = false) {
    const requestId = ++listRequestId;
    loading.value = true;
    error.value = null;

    const qs = buildQueryString({
      month: query.month,
      startDate: query.startDate,
      endDate: query.endDate,
      type: query.type,
      categoryId: query.categoryId,
      search: query.search,
      page: query.page,
      limit: query.limit,
    });

    const { data, error: apiError } = await api.get<TransactionListResponse>(
      `/api/v1/transactions${qs}`,
    );

    if (requestId !== listRequestId) {
      return { data: null, error: null, stale: true };
    }

    loading.value = false;

    if (apiError) {
      error.value = apiError;
      return { data: null, error: apiError, stale: false };
    }

    if (data) {
      if (append) {
        const existingIds = new Set(items.value.map((tx) => tx.id));
        const fresh = data.items.filter((tx) => !existingIds.has(tx.id));
        items.value = [...items.value, ...fresh];
      } else {
        items.value = data.items;
        lastQuery.value = { ...query, page: 1 };
      }
      totals.value = data.totals;
      pagination.value = data.pagination;
    }

    return { data, error: null, stale: false };
  }

  async function refreshActive() {
    const tasks: Promise<unknown>[] = [];

    if (lastSummaryMonth.value) {
      tasks.push(fetchSummary(lastSummaryMonth.value));
    }
    if (lastQuery.value) {
      tasks.push(fetchTransactions(lastQuery.value, false));
    }

    if (tasks.length > 0) {
      await Promise.all(tasks);
    }
  }

  async function createTransaction(dto: CreateTransactionPayload) {
    error.value = null;

    const { data, error: apiError } = await api.post<Transaction>(
      '/api/v1/transactions',
      dto,
    );

    if (apiError) {
      error.value = apiError;
      return { data: null, error: apiError };
    }

    mutationVersion.value += 1;
    await refreshActive();

    return { data, error: null };
  }

  async function updateTransaction(id: string, dto: UpdateTransactionPayload) {
    error.value = null;

    const { data, error: apiError } = await api.patch<Transaction>(
      `/api/v1/transactions/${id}`,
      dto,
    );

    if (apiError) {
      error.value = apiError;
      return { data: null, error: apiError };
    }

    if (data) {
      const idx = items.value.findIndex((tx) => tx.id === id);
      if (idx >= 0) {
        const next = [...items.value];
        next[idx] = data;
        items.value = next;
      }
    }

    mutationVersion.value += 1;
    await refreshActive();

    return { data, error: null };
  }

  async function deleteTransaction(id: string) {
    error.value = null;

    const { error: apiError } = await api.del(`/api/v1/transactions/${id}`);

    if (apiError) {
      error.value = apiError;
      return { success: false, error: apiError };
    }

    items.value = items.value.filter((tx) => tx.id !== id);
    mutationVersion.value += 1;
    await refreshActive();

    return { success: true, error: null };
  }

  async function importCsv(csvText: string) {
    error.value = null;

    const { data, error: apiError } = await api.post<CsvImportResult>(
      '/api/v1/transactions/import',
      { csvText },
    );

    if (apiError) {
      error.value = apiError;
      return { data: null, error: apiError };
    }

    if (data) {
      mutationVersion.value += 1;
      const categoryStore = useCategoryStore();
      const tasks: Promise<unknown>[] = [refreshActive()];
      if (data.categoriesCreated > 0) {
        tasks.push(categoryStore.fetchCategories());
      }
      await Promise.all(tasks);
    }

    return { data, error: null };
  }

  async function exportCsv(params: ExportTransactionsQuery = {}, filename?: string) {
    const qs = buildQueryString({
      month: params.month,
      startDate: params.startDate,
      endDate: params.endDate,
      type: params.type,
      categoryId: params.categoryId,
      search: params.search,
    });

    const suffix = params.month
      ? params.month
      : params.startDate && params.endDate
        ? `${params.startDate}_to_${params.endDate}`
        : 'all';
    const targetName = filename || `prospera-transactions-${suffix}.csv`;

    await api.downloadCsv(`/api/v1/transactions/export${qs}`, targetName);
  }

  async function fetchCategoryInsights(categoryId: string, month?: string) {
    const requestId = ++insightsRequestId;
    const query = buildQueryString({ month });

    const { data, error: apiError } = await api.get<CategoryInsights>(
      `/api/v1/transactions/category-insights/${encodeURIComponent(categoryId)}${query}`,
    );

    if (requestId !== insightsRequestId) {
      return { data: null, error: null, stale: true };
    }

    if (apiError) {
      return { data: null, error: apiError, stale: false };
    }

    return { data, error: null, stale: false };
  }

  async function fetchSuggestions(type: TransactionType) {
    const requestId = ++suggestionsRequestId;
    const query = buildQueryString({ type });

    const { data, error: apiError } = await api.get<TransactionSuggestion[]>(
      `/api/v1/transactions/suggestions${query}`,
    );

    if (requestId !== suggestionsRequestId) {
      return { data: null, error: null, stale: true };
    }

    if (apiError) {
      return { data: null, error: apiError, stale: false };
    }

    return { data: data ?? [], error: null, stale: false };
  }

  return {
    summary,
    items,
    totals,
    pagination,
    loading,
    summaryLoading,
    error,
    mutationVersion,
    fetchSummary,
    fetchTransactions,
    fetchCategoryInsights,
    fetchSuggestions,
    refreshActive,
    createTransaction,
    updateTransaction,
    deleteTransaction,
    importCsv,
    exportCsv,
  };
});
