// Validates a standard 5-field cron expression (minute hour day month weekday)
const CRON_FIELD_PATTERNS = [
  /^(\*|([0-9]|[1-5][0-9]))$/, // minute: 0-59
  /^(\*|([0-9]|1[0-9]|2[0-3]))$/, // hour: 0-23
  /^(\*|([1-9]|[12][0-9]|3[01]))$/, // day: 1-31
  /^(\*|([1-9]|1[0-2]))$/, // month: 1-12
  /^(\*|([0-6]))$/, // weekday: 0-6
];

export function isValidCronExpression(expr: string): boolean {
  if (!expr || typeof expr !== 'string') return false;
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) return false;

  // Allow */n step syntax and ranges like 1-5
  return parts.every((part) => {
    if (part === '*') return true;
    if (/^\*\/\d+$/.test(part)) return true;
    if (/^\d+-\d+$/.test(part)) return true;
    if (/^\d+(,\d+)*$/.test(part)) return true;
    if (/^\d+$/.test(part)) return true;
    return false;
  });
}
