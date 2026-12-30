import "server-only";

export function validTimeZone(value: string | null | undefined): string {
  try {
    new Intl.DateTimeFormat("es", { timeZone: value ?? "UTC" });
    return value ?? "UTC";
  } catch {
    return "UTC";
  }
}

export function localTime(now: Date, timeZone: string): { hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: validTimeZone(timeZone), hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const part = (type: string) => Number(parts.find((item) => item.type === type)?.value ?? 0);
  return { hour: part("hour"), minute: part("minute") };
}
