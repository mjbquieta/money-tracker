<script setup lang="ts">
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  type ChartData,
  type ChartOptions,
  type TooltipItem,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'vue-chartjs';
import type { MonthlyTrendPoint } from '~/types';
import { formatCurrency, formatMonthLabel } from '~/utils/format';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  Filler,
  ArcElement,
  Tooltip,
  Legend,
);

export type CashflowChartType = 'bar' | 'line' | 'pie';

interface Props {
  trend: MonthlyTrendPoint[];
  selectedMonth: string;
  currency?: string;
  chartType?: CashflowChartType;
  income?: number;
  expenses?: number;
}

const props = withDefaults(defineProps<Props>(), {
  currency: 'USD',
  chartType: 'pie',
  income: undefined,
  expenses: undefined,
});

const { isDark } = useTheme();

const selectedPoint = computed(() =>
  props.trend.find((point) => point.month === props.selectedMonth),
);

const selectedIncome = computed(() => props.income ?? selectedPoint.value?.income ?? 0);
const selectedExpenses = computed(() => props.expenses ?? selectedPoint.value?.expenses ?? 0);
const selectedNet = computed(() => selectedIncome.value - selectedExpenses.value);
const totalVolume = computed(() => selectedIncome.value + selectedExpenses.value);

const incomeShare = computed(() =>
  totalVolume.value > 0 ? (selectedIncome.value / totalVolume.value) * 100 : 0,
);
const expenseShare = computed(() =>
  totalVolume.value > 0 ? (selectedExpenses.value / totalVolume.value) * 100 : 0,
);

const centerMetric = computed(() => {
  if (selectedIncome.value > 0) {
    const ratio = (selectedExpenses.value / selectedIncome.value) * 100;
    const formatted = ratio >= 100 ? `${Math.round(ratio)}%` : `${ratio.toFixed(1)}%`;
    return {
      value: formatted,
      label: 'of income',
      isOver: ratio > 100,
    };
  }
  if (selectedExpenses.value > 0) {
    return {
      value: '100%',
      label: 'expenses',
      isOver: true,
    };
  }
  return {
    value: '0%',
    label: 'no activity',
    isOver: false,
  };
});

function buildTooltipTheme(dark: boolean) {
  return {
    enabled: true,
    backgroundColor: dark ? '#1A2130' : '#FFFFFF',
    borderColor: dark ? 'rgba(255, 255, 255, 0.12)' : '#E2E8F0',
    borderWidth: 1,
    titleColor: dark ? '#F8FAFC' : '#0F172A',
    bodyColor: dark ? '#94A3B8' : '#475569',
    titleFont: {
      family: 'Inter, system-ui, sans-serif',
      size: 12,
      weight: 600 as const,
    },
    bodyFont: {
      family: 'Inter, system-ui, sans-serif',
      size: 12,
    },
    padding: 10,
    cornerRadius: 10,
    displayColors: true,
    boxWidth: 8,
    boxHeight: 8,
    usePointStyle: true,
  };
}

const barChartData = computed<ChartData<'bar'>>(() => {
  const labels = props.trend.map((point) => point.label);
  const incomeColors = props.trend.map((point) =>
    point.month === props.selectedMonth ? '#34D399' : 'rgba(52, 211, 153, 0.35)',
  );
  const expenseColors = props.trend.map((point) =>
    point.month === props.selectedMonth ? '#FB7185' : 'rgba(251, 113, 133, 0.35)',
  );

  return {
    labels,
    datasets: [
      {
        label: 'Income',
        data: props.trend.map((point) => point.income),
        backgroundColor: incomeColors,
        hoverBackgroundColor: '#34D399',
        borderRadius: 5,
        borderSkipped: false,
        barPercentage: 0.72,
        categoryPercentage: 0.62,
        maxBarThickness: 22,
      },
      {
        label: 'Expenses',
        data: props.trend.map((point) => point.expenses),
        backgroundColor: expenseColors,
        hoverBackgroundColor: '#FB7185',
        borderRadius: 5,
        borderSkipped: false,
        barPercentage: 0.72,
        categoryPercentage: 0.62,
        maxBarThickness: 22,
      },
    ],
  };
});

const lineChartData = computed<ChartData<'line'>>(() => {
  const dark = isDark.value;
  const labels = props.trend.map((point) => point.label);
  const pointRadii = props.trend.map((point) =>
    point.month === props.selectedMonth ? 5 : 3,
  );
  const pointBorderColor = dark ? '#11161F' : '#FFFFFF';

  return {
    labels,
    datasets: [
      {
        label: 'Income',
        data: props.trend.map((point) => point.income),
        borderColor: '#34D399',
        backgroundColor: dark ? 'rgba(52, 211, 153, 0.12)' : 'rgba(16, 185, 129, 0.12)',
        fill: true,
        tension: 0.35,
        borderWidth: 2,
        pointRadius: pointRadii,
        pointHoverRadius: 6,
        pointBackgroundColor: '#34D399',
        pointBorderColor,
        pointBorderWidth: 2,
      },
      {
        label: 'Expenses',
        data: props.trend.map((point) => point.expenses),
        borderColor: '#FB7185',
        backgroundColor: dark ? 'rgba(251, 113, 133, 0.10)' : 'rgba(244, 63, 94, 0.10)',
        fill: true,
        tension: 0.35,
        borderWidth: 2,
        pointRadius: pointRadii,
        pointHoverRadius: 6,
        pointBackgroundColor: '#FB7185',
        pointBorderColor,
        pointBorderWidth: 2,
      },
    ],
  };
});

const doughnutChartData = computed<ChartData<'doughnut'>>(() => {
  const hasBoth = selectedIncome.value > 0 && selectedExpenses.value > 0;
  return {
    labels: ['Income', 'Expenses'],
    datasets: [
      {
        data: [selectedIncome.value, selectedExpenses.value],
        backgroundColor: ['#34D399', '#FB7185'],
        hoverBackgroundColor: ['#4ADE80', '#FDA4AF'],
        borderWidth: 0,
        borderRadius: hasBoth ? 6 : 0,
        spacing: hasBoth ? 3 : 0,
        hoverOffset: 4,
      },
    ],
  };
});

function buildCartesianScales(dark: boolean) {
  const gridColor = dark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(15, 23, 42, 0.06)';
  const mutedTickColor = '#64748B';
  const activeTickColor = dark ? '#F8FAFC' : '#0F172A';

  return {
    x: {
      grid: {
        display: false,
      },
      border: {
        display: false,
      },
      ticks: {
        color(ctx: { index: number }) {
          const point = props.trend[ctx.index];
          return point?.month === props.selectedMonth ? activeTickColor : mutedTickColor;
        },
        font: {
          family: 'Inter, system-ui, sans-serif',
          size: 11,
          weight: 500 as const,
        },
      },
    },
    y: {
      beginAtZero: true,
      border: {
        display: false,
      },
      grid: {
        color: gridColor,
      },
      ticks: {
        maxTicksLimit: 4,
        color: mutedTickColor,
        font: {
          family: 'Inter, system-ui, sans-serif',
          size: 11,
        },
        callback(value: string | number) {
          return formatCurrency(Number(value), props.currency, {
            compact: true,
            maximumFractionDigits: 1,
          });
        },
      },
    },
  };
}

const barChartOptions = computed<ChartOptions<'bar'>>(() => {
  const dark = isDark.value;
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: {
      duration: 240,
    },
    interaction: {
      mode: 'index',
      intersect: false,
    },
    plugins: {
      legend: {
        display: false,
      },
      tooltip: {
        ...buildTooltipTheme(dark),
        callbacks: {
          title(items: TooltipItem<'bar'>[]) {
            const idx = items[0]?.dataIndex;
            const point = idx !== undefined ? props.trend[idx] : undefined;
            return point ? formatMonthLabel(point.month) : '';
          },
          label(ctx: TooltipItem<'bar'>) {
            const value = Number(ctx.parsed.y ?? 0);
            return ` ${ctx.dataset.label}: ${formatCurrency(value, props.currency)}`;
          },
          afterBody(items: TooltipItem<'bar'>[]) {
            const idx = items[0]?.dataIndex;
            const point = idx !== undefined ? props.trend[idx] : undefined;
            if (!point) return [];
            return [` Net: ${formatCurrency(point.net, props.currency, { showSign: true })}`];
          },
        },
      },
    },
    scales: buildCartesianScales(dark),
  };
});

const lineChartOptions = computed<ChartOptions<'line'>>(() => {
  const dark = isDark.value;
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: {
      duration: 240,
    },
    interaction: {
      mode: 'index',
      intersect: false,
    },
    plugins: {
      legend: {
        display: false,
      },
      tooltip: {
        ...buildTooltipTheme(dark),
        callbacks: {
          title(items: TooltipItem<'line'>[]) {
            const idx = items[0]?.dataIndex;
            const point = idx !== undefined ? props.trend[idx] : undefined;
            return point ? formatMonthLabel(point.month) : '';
          },
          label(ctx: TooltipItem<'line'>) {
            const value = Number(ctx.parsed.y ?? 0);
            return ` ${ctx.dataset.label}: ${formatCurrency(value, props.currency)}`;
          },
          afterBody(items: TooltipItem<'line'>[]) {
            const idx = items[0]?.dataIndex;
            const point = idx !== undefined ? props.trend[idx] : undefined;
            if (!point) return [];
            return [` Net: ${formatCurrency(point.net, props.currency, { showSign: true })}`];
          },
        },
      },
    },
    scales: buildCartesianScales(dark),
  };
});

const doughnutChartOptions = computed<ChartOptions<'doughnut'>>(() => {
  const dark = isDark.value;
  return {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '70%',
    animation: {
      duration: 240,
    },
    plugins: {
      legend: {
        display: false,
      },
      tooltip: {
        ...buildTooltipTheme(dark),
        callbacks: {
          title() {
            return formatMonthLabel(props.selectedMonth);
          },
          label(ctx: TooltipItem<'doughnut'>) {
            const value = Number(ctx.parsed ?? 0);
            const share = totalVolume.value > 0 ? (value / totalVolume.value) * 100 : 0;
            return ` ${ctx.label}: ${formatCurrency(value, props.currency)} (${share.toFixed(1)}%)`;
          },
        },
      },
    },
  };
});
</script>

<template>
  <div class="relative w-full h-[196px] sm:h-[216px]">
    <Bar
      v-if="chartType === 'bar'"
      :data="barChartData"
      :options="barChartOptions"
    />

    <Line
      v-else-if="chartType === 'line'"
      :data="lineChartData"
      :options="lineChartOptions"
    />

    <div
      v-else
      class="h-full flex items-center justify-center sm:justify-between gap-4 sm:gap-6 px-1 sm:px-2"
    >
      <!-- Donut Ring -->
      <div class="relative w-[156px] h-[156px] sm:w-[184px] sm:h-[184px] shrink-0">
        <Doughnut
          v-if="totalVolume > 0"
          :data="doughnutChartData"
          :options="doughnutChartOptions"
        />
        <div
          v-else
          class="w-full h-full rounded-full border-[14px] border-[var(--bg-elevated)]"
        />

        <!-- Center Readout -->
        <div
          class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3"
        >
          <span
            :class="[
              'text-lg sm:text-xl font-semibold tabular-nums leading-tight',
              centerMetric.isOver
                ? 'text-coral-600 dark:text-coral-400'
                : 'text-[var(--text-primary)]',
            ]"
          >
            {{ centerMetric.value }}
          </span>
          <span class="text-[11px] text-[var(--text-muted)] mt-0.5">
            {{ centerMetric.label }}
          </span>
        </div>
      </div>

      <!-- Selected-Month Breakdown -->
      <div class="flex-1 min-w-0 max-w-[260px] space-y-3">
        <div class="space-y-1">
          <div class="flex items-center justify-between gap-2 text-xs">
            <span class="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
              <span class="w-2 h-2 rounded-full bg-[#34D399] shrink-0" />
              <span>Income</span>
            </span>
            <span class="text-[11px] tabular-nums text-[var(--text-muted)]">
              {{ incomeShare.toFixed(1) }}%
            </span>
          </div>
          <p class="text-sm sm:text-base font-semibold tabular-nums text-mint-600 dark:text-mint-400 truncate">
            {{ formatCurrency(selectedIncome, currency) }}
          </p>
        </div>

        <div class="space-y-1">
          <div class="flex items-center justify-between gap-2 text-xs">
            <span class="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
              <span class="w-2 h-2 rounded-full bg-[#FB7185] shrink-0" />
              <span>Expenses</span>
            </span>
            <span class="text-[11px] tabular-nums text-[var(--text-muted)]">
              {{ expenseShare.toFixed(1) }}%
            </span>
          </div>
          <p class="text-sm sm:text-base font-semibold tabular-nums text-coral-600 dark:text-coral-400 truncate">
            {{ formatCurrency(selectedExpenses, currency) }}
          </p>
        </div>

        <div class="pt-2.5 border-t border-hairline flex items-baseline justify-between gap-2">
          <span class="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Net</span>
          <span
            :class="[
              'text-xs sm:text-sm font-semibold tabular-nums truncate',
              selectedNet < 0
                ? 'text-coral-600 dark:text-coral-400'
                : 'text-[var(--text-primary)]',
            ]"
          >
            {{ formatCurrency(selectedNet, currency, { showSign: true }) }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
