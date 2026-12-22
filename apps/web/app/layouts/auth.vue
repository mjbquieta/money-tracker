<script setup lang="ts">
// Obsidian Bento centered auth layout
</script>

<template>
  <div
    class="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col items-center justify-center px-4 py-10 sm:py-14 relative overflow-hidden"
  >
    <!-- Subtle ambient obsidian glow -->
    <div
      class="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 w-[520px] h-[260px] rounded-full bg-mint-500/[0.06] blur-3xl"
      aria-hidden="true"
    />

    <!-- Brand mark -->
    <div class="relative mb-7 flex flex-col items-center">
      <NuxtLink
        to="/"
        class="inline-flex items-center gap-2.5 group focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 rounded-lg"
      >
        <img
          src="/prospera-icon.png"
          alt="Prospera"
          class="w-9 h-9 rounded-xl transition-transform duration-150 group-hover:scale-105"
        />
        <span class="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
          Prospera
        </span>
      </NuxtLink>
    </div>

    <!-- Centered Obsidian Bento Card -->
    <div class="relative w-full max-w-[420px]">
      <div class="bento-card p-6 sm:p-8">
        <slot />
      </div>
    </div>

    <!-- Minimal Footer -->
    <p class="relative mt-7 text-center text-xs text-[var(--text-muted)]">
      Personal cashflow clarity, built for calm focus.
    </p>
  </div>
</template>
