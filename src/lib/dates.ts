// Ledger dates are calendar dates, not instants. UTC formatting preserves the day
// in every browser timezone; inputs and query boundaries remain YYYY-MM-DD.
const calendarFormat = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "UTC" });
export function displayCalendarDate(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return day;
  const date = new Date(`${day}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === day ? calendarFormat.format(date) : day;
}
