import type { CurrencyCode } from '~/types';

export interface FormatCurrencyOptions {
  showSign?: boolean;
  compact?: boolean;
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
}

export function formatCurrency(
  amount: number,
  currency = 'USD',
  options: FormatCurrencyOptions = {},
): string {
  const { showSign = false, compact = false, minimumFractionDigits, maximumFractionDigits } =
    options;

  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const absAmount = Math.abs(safeAmount);
  const currencyCode = currency || 'USD';

  const intlOptions: Intl.NumberFormatOptions = {
    style: 'currency',
    currency: currencyCode,
  };

  if (compact) {
    intlOptions.notation = 'compact';
    intlOptions.maximumFractionDigits = maximumFractionDigits ?? 1;
  } else {
    if (minimumFractionDigits !== undefined) {
      intlOptions.minimumFractionDigits = minimumFractionDigits;
    }
    if (maximumFractionDigits !== undefined) {
      intlOptions.maximumFractionDigits = maximumFractionDigits;
    }
  }

  let formatted: string;
  try {
    formatted = new Intl.NumberFormat('en-US', intlOptions).format(absAmount);
  } catch {
    formatted = new Intl.NumberFormat('en-US', {
      ...intlOptions,
      currency: 'USD',
    }).format(absAmount);
  }

  if (safeAmount < 0) {
    return `-${formatted}`;
  }
  if (showSign && safeAmount > 0) {
    return `+${formatted}`;
  }
  return formatted;
}

export function getLocalTodayString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLocalMonthString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function parseUtcCalendarDate(dateStr: string): Date {
  const [yearStr, monthStr, dayStr] = dateStr.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  return new Date(Date.UTC(year, month - 1, day));
}

function formatUtcCalendarDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const SHORT_MONTHS = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
] as const;

const TITLE_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const SHORT_WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;

export function formatDateGroupHeader(
  dateStr: string,
  todayStr: string = getLocalTodayString(),
): string {
  const target = parseUtcCalendarDate(dateStr);
  if (Number.isNaN(target.getTime())) {
    return dateStr.toUpperCase();
  }

  const today = parseUtcCalendarDate(todayStr);
  const yesterday = new Date(today.getTime());
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const yesterdayStr = formatUtcCalendarDate(yesterday);

  const monthLabel = SHORT_MONTHS[target.getUTCMonth()];
  const day = target.getUTCDate();
  const year = target.getUTCFullYear();
  const todayYear = today.getUTCFullYear();
  const datePart = year === todayYear ? `${monthLabel} ${day}` : `${monthLabel} ${day}, ${year}`;

  if (dateStr === todayStr) {
    return `TODAY · ${datePart}`;
  }
  if (dateStr === yesterdayStr) {
    return `YESTERDAY · ${datePart}`;
  }

  const weekday = SHORT_WEEKDAYS[target.getUTCDay()];
  return `${weekday} · ${datePart}`;
}

export function formatShortDate(
  dateStr: string,
  referenceYear: number = new Date().getFullYear(),
): string {
  const target = parseUtcCalendarDate(dateStr);
  if (Number.isNaN(target.getTime())) {
    return dateStr;
  }

  const month = TITLE_MONTHS[target.getUTCMonth()];
  const day = target.getUTCDate();
  const year = target.getUTCFullYear();

  return year === referenceYear ? `${month} ${day}` : `${month} ${day}, ${year}`;
}

export function formatMonthLabel(monthStr: string): string {
  const [yearStr, monthPart] = monthStr.split('-');
  const year = Number(yearStr);
  const monthIdx = Number(monthPart) - 1;
  if (!Number.isFinite(year) || monthIdx < 0 || monthIdx > 11) {
    return monthStr;
  }
  return `${TITLE_MONTHS[monthIdx]} ${year}`;
}

export function formatCategoryLabel(
  cat?: { name: string; parent?: { id: string; name: string } | null } | null,
): string {
  if (!cat) {
    return 'Uncategorized';
  }
  return cat.parent ? `${cat.parent.name} › ${cat.name}` : cat.name;
}

export interface CategoryIconOption {
  key: CategoryIconKey;
  label: string;
}

export const CATEGORY_ICONS = [
  { key: 'utensils', label: 'Food & Dining' },
  { key: 'bolt', label: 'Bills & Utilities' },
  { key: 'car', label: 'Transport' },
  { key: 'shopping-bag', label: 'Shopping' },
  { key: 'film', label: 'Entertainment' },
  { key: 'heart', label: 'Health' },
  { key: 'tag', label: 'General' },
  { key: 'banknotes', label: 'Salary & Cash' },
  { key: 'briefcase', label: 'Freelance & Work' },
  { key: 'chart-bar', label: 'Investments' },
  { key: 'home', label: 'Housing' },
  { key: 'sparkles', label: 'Lifestyle' },
] as const;

export type CategoryIconKey = (typeof CATEGORY_ICONS)[number]['key'];

export interface CategoryColorOption {
  hex: string;
  label: string;
}

export const CATEGORY_COLORS: readonly CategoryColorOption[] = [
  { hex: '#10B981', label: 'Emerald' },
  { hex: '#34D399', label: 'Mint' },
  { hex: '#2DD4BF', label: 'Teal' },
  { hex: '#38BDF8', label: 'Sky' },
  { hex: '#60A5FA', label: 'Blue' },
  { hex: '#A78BFA', label: 'Violet' },
  { hex: '#F472B6', label: 'Pink' },
  { hex: '#FB7185', label: 'Coral' },
  { hex: '#F59E0B', label: 'Amber' },
  { hex: '#94A3B8', label: 'Slate' },
] as const;

export const SUPPORTED_CURRENCIES: readonly {
  code: CurrencyCode;
  symbol: string;
  name: string;
}[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
  { code: 'PHP', symbol: '₱', name: 'Philippine Peso' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar' },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar' },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar' },
] as const;
