const MAX_DT_CACHE = 32;
const PARTS_FORMATTER_CACHE = new Map<string, Intl.DateTimeFormat>();
const DISPLAY_FORMATTER_CACHE = new Map<string, Intl.DateTimeFormat>();

function getCachedFormatter(
  cache: Map<string, Intl.DateTimeFormat>,
  timeZone: string,
  locale: string,
  options: Intl.DateTimeFormatOptions
): Intl.DateTimeFormat {
  const cached = cache.get(timeZone);
  if (cached) return cached;

  if (cache.size >= MAX_DT_CACHE) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }

  const created = new Intl.DateTimeFormat(locale, { ...options, timeZone });
  cache.set(timeZone, created);
  return created;
}

/**
 * Formats an ISO timestamp into "YYYY-MM-DDTHH:mm" in the given IANA timezone for <input type="datetime-local">.
 */
export function isoToLocalDateTimeInput(
  iso: string | null,
  timeZone: string
): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  const parts = getZonedParts(date, timeZone);
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/**
 * Formats an ISO timestamp into separate date ("YYYY-MM-DD") and time ("HH:mm") strings in timeZone.
 */
export function isoToZonedDateAndTime(
  iso: string | Date,
  timeZone: string
): { date: string; time: string } {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  const parts = getZonedParts(date, timeZone);
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}

/**
 * Converts a trip-local "YYYY-MM-DDTHH:mm" (or date + time) into a UTC ISO string.
 */
export function localDateTimeInputToIso(
  value: string,
  timeZone: string
): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);

  return zonedWallTimeToIso({ year, month, day, hour, minute }, timeZone);
}

export function zonedDateAndTimeToIso(
  dateStr: string,
  timeStr: string,
  timeZone: string
): string | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  const timeMatch = /^(\d{2}):(\d{2})$/.exec((timeStr || "12:00").trim());
  if (!dateMatch || !timeMatch) return null;

  return zonedWallTimeToIso(
    {
      year: Number(dateMatch[1]),
      month: Number(dateMatch[2]),
      day: Number(dateMatch[3]),
      hour: Number(timeMatch[1]),
      minute: Number(timeMatch[2]),
    },
    timeZone
  );
}

function zonedWallTimeToIso(
  target: {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
  },
  timeZone: string
): string {
  const targetAsUtc = Date.UTC(
    target.year,
    target.month - 1,
    target.day,
    target.hour,
    target.minute,
    0,
    0
  );

  // Two-pass fixed-point adjustment handles DST offsets accurately.
  let guess = targetAsUtc;
  for (let i = 0; i < 2; i++) {
    const parts = getZonedParts(new Date(guess), timeZone);
    const observedAsUtc = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
      0,
      0
    );
    const diff = targetAsUtc - observedAsUtc;
    guess += diff;
    if (diff === 0) break;
  }

  return new Date(guess).toISOString();
}

function getZonedParts(date: Date, timeZone: string) {
  const formatter = getCachedFormatter(PARTS_FORMATTER_CACHE, timeZone, "en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = formatter.formatToParts(date);
  let year = "0000";
  let month = "01";
  let day = "01";
  let hour = "00";
  let minute = "00";

  for (const part of parts) {
    if (part.type === "year") year = part.value;
    else if (part.type === "month") month = part.value;
    else if (part.type === "day") day = part.value;
    else if (part.type === "hour") hour = part.value === "24" ? "00" : part.value;
    else if (part.type === "minute") minute = part.value;
  }

  return { year, month, day, hour, minute };
}

export function formatStopDateTime(
  iso: string | null,
  timeZone: string
): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;

  return getCachedFormatter(DISPLAY_FORMATTER_CACHE, timeZone, "en-IN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatDurationMinutes(minutes: number | null): string | null {
  if (minutes === null || minutes < 0) return null;
  if (minutes < 60) return `${minutes}m`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins === 0 ? `${hrs}h 0m` : `${hrs}h ${mins}m`;
}
