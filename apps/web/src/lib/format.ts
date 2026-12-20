const dateTimeFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
});
const relativeFormat = new Intl.RelativeTimeFormat("en-GB", { numeric: "auto" });

export function formatDateTime(iso: string): string {
  return dateTimeFormat.format(new Date(iso));
}

/** "just now", "3 minutes ago", "2 hours ago"; older than a day falls back to the date. */
export function formatRelativeTime(iso: string, now = Date.now()): string {
  const seconds = Math.round((now - new Date(iso).getTime()) / 1000);
  if (seconds < 45) return "just now";
  if (seconds < 3600) return relativeFormat.format(-Math.round(seconds / 60), "minute");
  if (seconds < 86_400) return relativeFormat.format(-Math.round(seconds / 3600), "hour");

  return formatDateTime(iso);
}
