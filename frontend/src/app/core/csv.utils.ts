/**
 * Quotes a CSV value the same way the backend's `ReportingController.escape` does:
 * embedded quotes are doubled, and a leading formula trigger is neutralised so the
 * file cannot execute anything when opened in a spreadsheet.
 */
export function escapeCsv(input: string | null | undefined): string {
  if (input === null || input === undefined) {
    return '""';
  }
  let value = String(input);
  if (value.length > 0 && '=+-@\t\r'.indexOf(value.charAt(0)) >= 0) {
    value = `'${value}`;
  }
  return `"${value.replace(/"/g, '""')}"`;
}
