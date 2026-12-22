import { defineStore } from 'pinia';
import { formatMonthLabel, getLocalMonthString } from '~/utils/format';

function shiftMonth(monthStr: string, delta: number): string {
  const [yearStr, monthPart] = monthStr.split('-');
  const year = Number(yearStr);
  const monthIndex = Number(monthPart) - 1;
  const shifted = new Date(Date.UTC(year, monthIndex + delta, 1));
  const nextYear = shifted.getUTCFullYear();
  const nextMonth = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  return `${nextYear}-${nextMonth}`;
}

export const useMonthStore = defineStore('month', () => {
  const currentMonth = ref<string>(getLocalMonthString());

  const label = computed(() => formatMonthLabel(currentMonth.value));

  const isCurrentMonth = computed(() => currentMonth.value === getLocalMonthString());

  function prevMonth() {
    currentMonth.value = shiftMonth(currentMonth.value, -1);
  }

  function nextMonth() {
    currentMonth.value = shiftMonth(currentMonth.value, 1);
  }

  function resetToCurrentMonth() {
    currentMonth.value = getLocalMonthString();
  }

  function setMonth(month: string) {
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      currentMonth.value = month;
    }
  }

  return {
    currentMonth,
    label,
    isCurrentMonth,
    prevMonth,
    nextMonth,
    resetToCurrentMonth,
    setMonth,
  };
});
