<script setup lang="ts">
import {
  CheckCircleIcon,
  ExclamationTriangleIcon,
  InformationCircleIcon,
  XCircleIcon,
} from '@heroicons/vue/24/outline';

interface Props {
  type?: 'error' | 'success' | 'warning' | 'info';
  message: string | string[];
}

const props = withDefaults(defineProps<Props>(), {
  type: 'error',
});

const typeStyles = {
  error: {
    container: 'bg-coral-500/10 border-coral-500/25 text-coral-600 dark:text-coral-400',
    icon: XCircleIcon,
  },
  success: {
    container: 'bg-mint-500/10 border-mint-500/25 text-mint-600 dark:text-mint-400',
    icon: CheckCircleIcon,
  },
  warning: {
    container: 'bg-amber-500/10 border-amber-500/25 text-amber-600 dark:text-amber-400',
    icon: ExclamationTriangleIcon,
  },
  info: {
    container: 'bg-sky-500/10 border-sky-500/25 text-sky-600 dark:text-sky-400',
    icon: InformationCircleIcon,
  },
};

const currentStyle = computed(() => typeStyles[props.type]);

const messages = computed(() => {
  return Array.isArray(props.message) ? props.message : [props.message];
});
</script>

<template>
  <div
    role="alert"
    :class="[
      'flex items-start gap-2.5 px-3.5 py-3 border rounded-xl text-sm leading-relaxed',
      currentStyle.container,
    ]"
  >
    <component :is="currentStyle.icon" class="w-4 h-4 mt-0.5 flex-shrink-0" />
    <div class="min-w-0 flex-1">
      <ul v-if="messages.length > 1" class="list-disc list-inside space-y-1">
        <li v-for="(msg, index) in messages" :key="index">{{ msg }}</li>
      </ul>
      <p v-else>{{ messages[0] }}</p>
    </div>
  </div>
</template>
