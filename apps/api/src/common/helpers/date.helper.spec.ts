import {
  advanceRecurrenceDate,
  decimalToNumber,
  formatCalendarDate,
  getMonthBounds,
  getPreviousMonth,
  parseCalendarDate,
  resolveLocalToday,
} from './date.helper';

describe('date.helper', () => {
  it('resolves local date in Asia/Manila (+08:00) vs UTC', () => {
    const utcEvening = new Date('2026-12-17T20:00:00.000Z');
    expect(resolveLocalToday('Asia/Manila', utcEvening)).toBe('2026-12-18');
    expect(resolveLocalToday('UTC', utcEvening)).toBe('2026-12-17');
  });

  it('falls back to UTC when timezone header is missing or invalid', () => {
    const now = new Date('2026-12-17T20:00:00.000Z');
    expect(resolveLocalToday(undefined, now)).toBe('2026-12-17');
    expect(resolveLocalToday('Mars/Olympus', now)).toBe('2026-12-17');
  });

  it('clamps MONTHLY anchor day 31 across short and leap months', () => {
    expect(advanceRecurrenceDate('2026-01-31', '2026-01-31', 'MONTHLY')).toBe(
      '2026-02-28',
    );
    expect(advanceRecurrenceDate('2026-02-28', '2026-01-31', 'MONTHLY')).toBe(
      '2026-03-31',
    );
    expect(advanceRecurrenceDate('2024-01-31', '2024-01-31', 'MONTHLY')).toBe(
      '2024-02-29',
    );
  });

  it('clamps YEARLY Feb 29 anchor to Feb 28 in non-leap year', () => {
    expect(advanceRecurrenceDate('2024-02-29', '2024-02-29', 'YEARLY')).toBe(
      '2025-02-28',
    );
  });

  it('steps DAILY, WEEKLY, BIWEEKLY accurately across month boundaries', () => {
    expect(advanceRecurrenceDate('2026-01-31', '2026-01-31', 'DAILY')).toBe(
      '2026-02-01',
    );
    expect(advanceRecurrenceDate('2026-01-28', '2026-01-28', 'WEEKLY')).toBe(
      '2026-02-04',
    );
    expect(advanceRecurrenceDate('2026-01-20', '2026-01-20', 'BIWEEKLY')).toBe(
      '2026-02-03',
    );
  });

  it('computes month bounds and previous months', () => {
    const bounds = getMonthBounds('2026-02');
    expect(bounds.startStr).toBe('2026-02-01');
    expect(bounds.endStr).toBe('2026-02-28');
    expect(bounds.daysInMonth).toBe(28);
    expect(bounds.start.toISOString()).toBe('2026-02-01T00:00:00.000Z');
    expect(bounds.end.toISOString()).toBe('2026-02-28T00:00:00.000Z');
    expect(getPreviousMonth('2026-01', 1)).toBe('2025-12');
    expect(getPreviousMonth('2026-03', 5)).toBe('2025-10');
  });

  it('parses and formats calendar dates in UTC without day shift', () => {
    const parsed = parseCalendarDate('2026-07-04');
    expect(parsed.toISOString()).toBe('2026-07-04T00:00:00.000Z');
    expect(formatCalendarDate(parsed)).toBe('2026-07-04');
  });

  it('converts Prisma Decimal-like values and numbers to 2-decimal JS numbers', () => {
    expect(decimalToNumber({ toNumber: () => 123.456 })).toBe(123.46);
    expect(decimalToNumber(49.994)).toBe(49.99);
    expect(decimalToNumber('10.125')).toBe(10.13);
    expect(decimalToNumber(null)).toBe(0);
    expect(decimalToNumber(undefined)).toBe(0);
  });
});
