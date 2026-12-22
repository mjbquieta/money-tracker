<script setup lang="ts">
import type { Component } from 'vue';
import {
  BanknotesIcon,
  BoltIcon,
  BriefcaseIcon,
  ChartBarIcon,
  FilmIcon,
  HeartIcon,
  HomeIcon,
  ShoppingBagIcon,
  SparklesIcon,
  TagIcon,
} from '@heroicons/vue/24/outline';

interface Props {
  icon?: string;
  color?: string;
  size?: 'sm' | 'md' | 'lg';
}

const props = withDefaults(defineProps<Props>(), {
  icon: 'tag',
  color: '#94A3B8',
  size: 'md',
});

const heroIconMap: Record<string, Component> = {
  bolt: BoltIcon,
  'shopping-bag': ShoppingBagIcon,
  film: FilmIcon,
  heart: HeartIcon,
  tag: TagIcon,
  banknotes: BanknotesIcon,
  briefcase: BriefcaseIcon,
  'chart-bar': ChartBarIcon,
  home: HomeIcon,
  sparkles: SparklesIcon,
};

function parseHexColor(hex: string): [number, number, number] | null {
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const r = parseInt(cleaned[0]! + cleaned[0]!, 16);
    const g = parseInt(cleaned[1]! + cleaned[1]!, 16);
    const b = parseInt(cleaned[2]! + cleaned[2]!, 16);
    return [r, g, b];
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    return [r, g, b];
  }
  return null;
}

const resolvedColor = computed(() => {
  const rgb = parseHexColor(props.color || '');
  return rgb ? props.color : '#94A3B8';
});

const tileStyle = computed(() => {
  const rgb = parseHexColor(resolvedColor.value) ?? [148, 163, 184];
  const [r, g, b] = rgb;
  return {
    backgroundColor: `rgba(${r}, ${g}, ${b}, 0.14)`,
    borderColor: `rgba(${r}, ${g}, ${b}, 0.22)`,
    color: resolvedColor.value,
  };
});

const sizeConfig = computed(() => {
  switch (props.size) {
    case 'sm':
      return { tile: 'w-7 h-7 rounded-lg', icon: 'w-3.5 h-3.5' };
    case 'lg':
      return { tile: 'w-11 h-11 rounded-xl', icon: 'w-5 h-5' };
    case 'md':
    default:
      return { tile: 'w-9 h-9 rounded-xl', icon: 'w-[18px] h-[18px]' };
  }
});

const resolvedHeroIcon = computed<Component>(() => {
  return heroIconMap[props.icon] ?? TagIcon;
});
</script>

<template>
  <span
    :class="[
      'inline-flex items-center justify-center flex-shrink-0 border transition-colors duration-150',
      sizeConfig.tile,
    ]"
    :style="tileStyle"
    aria-hidden="true"
  >
    <!-- Custom Heroicons-matched outline SVG for utensils -->
    <svg
      v-if="icon === 'utensils'"
      :class="sizeConfig.icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.65"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M4.5 3.75v5.5a3 3 0 0 0 3 3m0 0v8m0-8a3 3 0 0 0 3-3v-5.5m-3 0v5.5" />
      <path d="M16.5 3.75v16.5m0-16.5c2.25 1.5 3 4.25 3 7.5h-3" />
    </svg>

    <!-- Custom Heroicons-matched outline SVG for car -->
    <svg
      v-else-if="icon === 'car'"
      :class="sizeConfig.icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.65"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M5 11.25 6.8 6.9A2 2 0 0 1 8.65 5.65h6.7a2 2 0 0 1 1.85 1.25L19 11.25" />
      <path d="M3.75 13.25a2 2 0 0 1 2-2h12.5a2 2 0 0 1 2 2v3a1 1 0 0 1-1 1h-1a1.5 1.5 0 0 1-1.5-1.5v-.5h-9.5v.5a1.5 1.5 0 0 1-1.5 1.5h-1a1 1 0 0 1-1-1v-3Z" />
      <circle cx="7.5" cy="14" r="0.75" fill="currentColor" stroke="none" />
      <circle cx="16.5" cy="14" r="0.75" fill="currentColor" stroke="none" />
    </svg>

    <component :is="resolvedHeroIcon" v-else :class="sizeConfig.icon" />
  </span>
</template>
