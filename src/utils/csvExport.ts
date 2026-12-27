/**
 * Shared RFC-4180 CSV cell quoting and CWE-1236 spreadsheet formula injection sanitizer.
 * Neutralizes leading whitespace followed by =, +, -, @, TAB, or CR, and flattens newlines.
 */
export function sanitizeCsvCell(value: unknown): string {
  const raw =
    value === undefined || value === null
      ? ''
      : typeof value === 'number'
        ? Number.isFinite(value)
          ? String(value)
          : ''
        : typeof value === 'object'
          ? JSON.stringify(value)
          : String(value);
  const cleaned = raw.replace(/\r\n/g, ' ').replace(/[\r\n]/g, ' ');
  const neutralized = /^[\s]*[=+\-@\t\r]/.test(cleaned) ? `'${cleaned}` : cleaned;
  return `"${neutralized.replace(/"/g, '""')}"`;
}
