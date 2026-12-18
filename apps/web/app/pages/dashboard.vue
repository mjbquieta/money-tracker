<script setup lang="ts">
definePageMeta({
  layout: false,
});

await navigateTo('/overview', { replace: true });
</script>

<template>
  <div class="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center">
    <div
      class="w-6 h-6 border-2 border-mint-500/25 border-t-mint-500 rounded-full animate-spin"
      aria-label="Redirecting"
    />
  </div>
</template>
