// Pure scheduling helpers (no I/O) so the rules can be unit tested.
export type Slot = { day: number; time: string };

function localParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", weekday: "short",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return {
    year: Number(get("year")), month: Number(get("month")), day: Number(get("day")),
    hour: Number(get("hour")), minute: Number(get("minute")), weekday: days.indexOf(get("weekday")),
  };
}

/** UTC instant for a wall-clock time in a time zone. */
export function zonedToUtc(year: number, month: number, day: number, hour: number, minute: number, timeZone: string) {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const p = localParts(new Date(guess), timeZone);
  const offset = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - guess;
  return new Date(guess - offset);
}

/** Slot occurrences that started within the last `windowMinutes` (inclusive of now). */
export function dueOccurrences(slots: Slot[], timeZone: string, now: Date, windowMinutes: number): Date[] {
  const due: Date[] = [];
  for (const back of [0, 1]) {
    const ref = new Date(now.getTime() - back * 86400000);
    const p = localParts(ref, timeZone);
    for (const slot of slots) {
      if (slot.day !== p.weekday) continue;
      const [h = "0", m = "0"] = slot.time.split(":");
      const at = zonedToUtc(p.year, p.month, p.day, Number(h), Number(m), timeZone);
      const age = now.getTime() - at.getTime();
      if (age >= 0 && age < windowMinutes * 60000) due.push(at);
    }
  }
  return due;
}

export function instagramCaption(caption: string, hashtags: string) {
  return [caption.trim(), hashtags.trim()].filter(Boolean).join("\n\n").slice(0, 2200);
}
