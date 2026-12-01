/*! Copyright (c) 2026, XAPP AI */
import type { DateTime } from "stentor-models";

/**
 * Helpers shared by the CRM services in `@xapp/stentor-service-*`. Each of those packages used
 * to carry its own copy; the copies agreed except for `getNextDays`, where two of them used a
 * fixed UTC-4 offset that is wrong during standard time. This keeps the timezone-aware version.
 */

/** The timezone `getNextDays` counts in when none is given. */
export const DEFAULT_CRM_TIMEZONE = "America/New_York";

/**
 * Is the value a string with something other than whitespace in it?
 */
export function isValidString(s: unknown): s is string {
    return typeof s === "string" && s.trim().length > 0;
}

/**
 * Is the value a parseable ISO 8601 timestamp (date and time)?
 */
export function isValidISOString(s: unknown): s is string {
    return isValidString(s) && s.includes("T") && !isNaN(new Date(s).getTime());
}

/**
 * Is the value an http(s) URL? Anything else (`javascript:`, `data:`, free text) is rejected.
 */
export function isValidUrl(s: unknown): s is string {
    if (!isValidString(s)) {
        return false;
    }
    try {
        const url = new URL(s);
        return url.protocol === "http:" || url.protocol === "https:";
    } catch {
        return false;
    }
}

/**
 * The `[Partial Form Fill]` / `[Partial Chat Capture]` prefix of an incomplete lead's label
 * (rule 2 of the partial/abandoned lead standard in stentor-core's `packages/services/README.md`).
 */
export function incompleteLeadPrefix(hasTranscript: boolean): string {
    return hasTranscript ? "[Partial Chat Capture]" : "[Partial Form Fill]";
}

/**
 * The next n calendar days after today, where "today" is the date in the given IANA timezone.
 *
 * @param n - How many days, starting with tomorrow
 * @param timezone - IANA timezone, for example "America/Chicago". Defaults to America/New_York.
 * @throws RangeError when the timezone is not a known IANA zone
 */
export function getNextDays(n: number, timezone: string = DEFAULT_CRM_TIMEZONE): DateTime[] {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        year: "numeric",
        month: "numeric",
        day: "numeric"
    }).formatToParts(new Date());
    const part = (type: string): number => Number(parts.find((p) => p.type === type)?.value);

    const year = part("year");
    const month = part("month") - 1;
    const day = part("day");

    const dates: DateTime[] = [];
    for (let i = 1; i <= n; i++) {
        // Calendar arithmetic in UTC, so no local DST change can move the date.
        const next = new Date(Date.UTC(year, month, day + i));
        const y = next.getUTCFullYear();
        const m = (next.getUTCMonth() + 1).toString().padStart(2, "0");
        const d = next.getUTCDate().toString().padStart(2, "0");
        dates.push({ date: `${y}-${m}-${d}` });
    }

    return dates;
}
