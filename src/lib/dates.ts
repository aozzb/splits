// Expense dates are plain calendar days ("2026-12-24") with no time or zone attached.

const indiaDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });

/** Today's date in India. The server runs in UTC, which is a day behind until 5:30 am. */
export const todayInIndia = (now: Date = new Date()): string => indiaDay.format(now);

/** "24 Dec", or "24 Dec 2025" when it is not this year. */
export function formatDay(day: string, today: string = todayInIndia()): string {
  const sameYear = day.slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: sameYear ? undefined : "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
}
