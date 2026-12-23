import { defineStore } from 'pinia';
import type {
  ApiError,
  CreateRoadmapItemPayload,
  RoadmapItem,
  RoadmapListResponse,
  RoadmapQuery,
  ToggleVoteResponse,
  UpdateRoadmapItemPayload,
} from '~/types';

function buildQueryString(params: Record<string, string | undefined>): string {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      searchParams.set(key, value);
    }
  }
  const serialized = searchParams.toString();
  return serialized ? `?${serialized}` : '';
}

export const useRoadmapStore = defineStore('roadmap', () => {
  const api = useApi();

  const items = ref<RoadmapItem[]>([]);
  const isAdmin = ref(false);
  const loading = ref(false);
  const error = ref<ApiError | null>(null);
  const votingIds = ref<Set<string>>(new Set());

  let fetchRequestId = 0;

  /** Fetch public/authenticated roadmap items with stale-response protection. */
  async function fetchRoadmap(query: RoadmapQuery = {}) {
    const requestId = ++fetchRequestId;
    loading.value = true;
    error.value = null;

    const qs = buildQueryString({
      status: query.status,
      area: query.area,
      sort: query.sort,
    });

    const { data, error: apiError } = await api.get<RoadmapListResponse>(
      `/api/v1/roadmap${qs}`,
      { optionalAuth: true },
    );

    if (requestId !== fetchRequestId) {
      return { data: null, error: null, stale: true };
    }

    loading.value = false;

    if (apiError) {
      error.value = apiError;
      return { data: null, error: apiError, stale: false };
    }

    if (data) {
      items.value = data.items;
      isAdmin.value = data.isAdmin;
    }

    return { data, error: null, stale: false };
  }

  /** Create a new feature request (or admin-curated roadmap item) and prepend locally. */
  async function createItem(payload: CreateRoadmapItemPayload) {
    error.value = null;

    const { data, error: apiError } = await api.post<RoadmapItem>(
      '/api/v1/roadmap',
      payload,
    );

    if (apiError) {
      error.value = apiError;
      return { data: null, error: apiError };
    }

    if (data) {
      const exists = items.value.some((item) => item.id === data.id);
      items.value = exists
        ? items.value.map((item) => (item.id === data.id ? data : item))
        : [data, ...items.value];
    }

    return { data, error: null };
  }

  /** Optimistically toggle the current user's vote on an item, rolling back on error. */
  async function toggleVote(id: string) {
    if (votingIds.value.has(id)) {
      return { data: null, error: null };
    }

    const target = items.value.find((item) => item.id === id);
    if (!target) {
      return { data: null, error: null };
    }

    if (target.status === 'SHIPPED') {
      return {
        data: null,
        error: { statusCode: 400, message: 'Cannot vote on shipped items.' },
      };
    }

    const nextVoting = new Set(votingIds.value);
    nextVoting.add(id);
    votingIds.value = nextVoting;
    error.value = null;

    const prevHasVoted = target.hasVoted;
    const prevVoteCount = target.voteCount;
    const optimisticHasVoted = !prevHasVoted;
    const optimisticVoteCount = Math.max(
      0,
      prevVoteCount + (optimisticHasVoted ? 1 : -1),
    );

    items.value = items.value.map((item) =>
      item.id === id
        ? {
            ...item,
            hasVoted: optimisticHasVoted,
            voteCount: optimisticVoteCount,
          }
        : item,
    );

    try {
      const { data, error: apiError } = await api.post<ToggleVoteResponse>(
        `/api/v1/roadmap/${id}/vote`,
      );

      if (apiError || !data) {
        items.value = items.value.map((item) =>
          item.id === id
            ? { ...item, hasVoted: prevHasVoted, voteCount: prevVoteCount }
            : item,
        );
        if (apiError) {
          error.value = apiError;
        }
        return { data: null, error: apiError };
      }

      items.value = items.value.map((item) =>
        item.id === id
          ? { ...item, hasVoted: data.hasVoted, voteCount: data.voteCount }
          : item,
      );

      return { data, error: null };
    } finally {
      const afterVoting = new Set(votingIds.value);
      afterVoting.delete(id);
      votingIds.value = afterVoting;
    }
  }

  /** Update a roadmap item (admin) and sync local state immediately. */
  async function updateItem(id: string, payload: UpdateRoadmapItemPayload) {
    error.value = null;

    const { data, error: apiError } = await api.patch<RoadmapItem>(
      `/api/v1/roadmap/${id}`,
      payload,
    );

    if (apiError) {
      error.value = apiError;
      return { data: null, error: apiError };
    }

    if (data) {
      const exists = items.value.some((item) => item.id === id);
      items.value = exists
        ? items.value.map((item) => (item.id === id ? data : item))
        : [data, ...items.value];
    }

    return { data, error: null };
  }

  /** Soft-delete a roadmap item and remove it from local state immediately. */
  async function deleteItem(id: string) {
    error.value = null;

    const { error: apiError } = await api.del<{ deleted: true }>(
      `/api/v1/roadmap/${id}`,
    );

    if (apiError) {
      error.value = apiError;
      return { success: false, error: apiError };
    }

    items.value = items.value.filter((item) => item.id !== id);

    return { success: true, error: null };
  }

  /** Clear user-specific state (admin flag, vote/author indicators, in-flight locks). */
  function clearUserState() {
    isAdmin.value = false;
    votingIds.value = new Set();
    items.value = items.value.map((item) => ({
      ...item,
      hasVoted: false,
      isAuthor: false,
    }));
  }

  return {
    items,
    isAdmin,
    loading,
    error,
    votingIds,
    fetchRoadmap,
    createItem,
    toggleVote,
    updateItem,
    deleteItem,
    clearUserState,
  };
});
