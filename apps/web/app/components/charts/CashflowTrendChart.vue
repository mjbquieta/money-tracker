<script setup lang="ts">
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
  type ChartData,
  type ChartOptions,
  type TooltipItem,
} from 'chart.js';
import { Bar } from 'vue-chartjs';
import type { MonthlyTrendPoint } from '~/types';
import { formatCurrency, formatMonthLabel } from '~/utils/format';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

interface Props {
  trend: MonthlyTrendPoint[];
  selectedMonth: string;
  currency?: string;
}

const props = withDefaults(defineProps<Props>(), {
  currency: 'USD',
});

const { isDark } = useTheme();

const chartData = computed<ChartData<'bar'>>(() => {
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

const chartOptions = computed<ChartOptions<'bar'>>(() => {
  const dark = isDark.value;
  const gridColor = dark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(15, 23, 42, 0.06)';
  const mutedTickColor = '#64748B';
  const activeTickColor = dark ? '#F8FAFC' : '#0F172A';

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
        enabled: true,
        backgroundColor: dark ? '#1A2130' : '#FFFFFF',
        borderColor: dark ? 'rgba(255, 255, 255, 0.12)' : '#E2E8F0',
        borderWidth: 1,
        titleColor: dark ? '#F8FAFC' : '#0F172A',
        bodyColor: dark ? '#94A3B8' : '#475569',
        titleFont: {
          family: 'Inter, system-ui, sans-serif',
          size: 12,
          weight: 600,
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
    scales: {
      x: {
        grid: {
          display: false,
        },
        border: {
          display: false,
        },
        ticks: {
          color(ctx) {
            const point = props.trend[ctx.index];
            return point?.month === props.selectedMonth ? activeTickColor : mutedTickColor;
          },
          font: {
            family: 'Inter, system-ui, sans-serif',
            size: 11,
            weight: 500,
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
          callback(value) {
            return formatCurrency(Number(value), props.currency, {
              compact: true,
              maximumFractionDigits: 1,
            });
          },
        },
      },
    },
  };
});
</script>

<template>
  <div class="relative w-full h-[196px] sm:h-[216px]">
    <Bar :data="chartData" :options="chartOptions" />
  </div>
</template>
