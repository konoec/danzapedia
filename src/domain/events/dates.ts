import { type DomainResult, failSingle, ok } from "../shared/result";

export const LIMA_TIMEZONE = "America/Lima";
const LIMA_OFFSET_HOURS = 5;
const LIMA_OFFSET_MS = -LIMA_OFFSET_HOURS * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const YEAR_MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

export type QuickDatePreset = "HOY" | "ESTE_FIN_DE_SEMANA" | "ESTE_MES";

export interface DateRange {
  start: Date;
  endExclusive: Date;
}

export interface EventDateInput {
  fecha_inicio: Date;
  fecha_fin?: Date | null;
}

export interface SchedulableEvent extends EventDateInput {
  id: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function isValidDateInstance(value: Date | null | undefined): value is Date {
  return value instanceof Date && !Number.isNaN(value.getTime());
}

function getLimaCivilParts(date: Date): {
  year: number;
  month: number;
  day: number;
  dayOfWeek: number;
} {
  const shifted = new Date(date.getTime() + LIMA_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    dayOfWeek: shifted.getUTCDay(),
  };
}

function limaMidnightToUtc(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day, LIMA_OFFSET_HOURS, 0, 0, 0));
}

export function toLimaDateKey(date: Date): string {
  const { year, month, day } = getLimaCivilParts(date);
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function validateEventDates(
  fecha_inicio: Date | null | undefined,
  fecha_fin?: Date | null,
): DomainResult<{ fecha_inicio: Date | null; fecha_fin: Date | null }> {
  const hasStart = fecha_inicio !== null && fecha_inicio !== undefined;
  const hasEnd = fecha_fin !== null && fecha_fin !== undefined;

  if (hasStart && !isValidDateInstance(fecha_inicio)) {
    return failSingle(
      "fecha_inicio",
      "INVALID_DATE",
      "La fecha de inicio no es válida.",
    );
  }

  if (hasEnd && !isValidDateInstance(fecha_fin)) {
    return failSingle(
      "fecha_fin",
      "INVALID_DATE",
      "La fecha de fin no es válida.",
    );
  }

  if (!hasStart && hasEnd) {
    return failSingle(
      "fecha_fin",
      "FECHA_FIN_WITHOUT_INICIO",
      "No se puede registrar fecha_fin sin fecha_inicio.",
    );
  }

  if (hasStart && hasEnd && fecha_fin.getTime() <= fecha_inicio.getTime()) {
    return failSingle(
      "fecha_fin",
      "FECHA_FIN_NOT_AFTER_INICIO",
      "La fecha de fin debe ser estrictamente posterior a la fecha de inicio.",
    );
  }

  return ok({
    fecha_inicio: hasStart ? fecha_inicio : null,
    fecha_fin: hasEnd ? fecha_fin : null,
  });
}

export function getCalendarDayKeys(
  fecha_inicio: Date,
  fecha_fin?: Date | null,
): string[] {
  const startParts = getLimaCivilParts(fecha_inicio);
  const startKey = `${startParts.year}-${pad2(startParts.month)}-${pad2(startParts.day)}`;

  if (!fecha_fin) {
    return [startKey];
  }

  const endParts = getLimaCivilParts(fecha_fin);
  const startDayUtc = Date.UTC(startParts.year, startParts.month - 1, startParts.day);
  const endDayUtc = Date.UTC(endParts.year, endParts.month - 1, endParts.day);

  if (endDayUtc <= startDayUtc) {
    return [startKey];
  }

  const keys: string[] = [];
  for (let t = startDayUtc; t <= endDayUtc; t += DAY_MS) {
    const d = new Date(t);
    keys.push(
      `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`,
    );
  }
  return keys;
}

export function overlapsDateRange(
  event: EventDateInput,
  range: DateRange,
): boolean {
  const startMs = event.fecha_inicio.getTime();
  if (!event.fecha_fin) {
    return startMs >= range.start.getTime() && startMs < range.endExclusive.getTime();
  }

  const endMs = event.fecha_fin.getTime();
  return startMs < range.endExclusive.getTime() && endMs >= range.start.getTime();
}

export function buildAgendaList<T extends SchedulableEvent>(
  events: readonly T[],
  range?: DateRange,
): T[] {
  const seen = new Set<string>();
  const filtered: T[] = [];

  for (const event of events) {
    if (seen.has(event.id)) {
      continue;
    }
    if (range && !overlapsDateRange(event, range)) {
      continue;
    }
    seen.add(event.id);
    filtered.push(event);
  }

  return filtered.sort((a, b) => {
    const diff = a.fecha_inicio.getTime() - b.fecha_inicio.getTime();
    return diff !== 0 ? diff : a.id.localeCompare(b.id);
  });
}

export function buildMonthlyCalendarMap<T extends SchedulableEvent>(
  events: readonly T[],
  yearMonth: string,
): Record<string, T[]> {
  const monthPrefix = `${yearMonth}-`;
  const map: Record<string, T[]> = {};

  const sorted = [...events].sort((a, b) => {
    const diff = a.fecha_inicio.getTime() - b.fecha_inicio.getTime();
    return diff !== 0 ? diff : a.id.localeCompare(b.id);
  });

  for (const event of sorted) {
    const dayKeys = getCalendarDayKeys(event.fecha_inicio, event.fecha_fin);
    for (const dayKey of dayKeys) {
      if (!dayKey.startsWith(monthPrefix)) {
        continue;
      }
      const bucket = map[dayKey] ?? [];
      if (!bucket.some((item) => item.id === event.id)) {
        bucket.push(event);
      }
      map[dayKey] = bucket;
    }
  }

  return map;
}

export function isEventPast(event: EventDateInput, now: Date): boolean {
  if (event.fecha_fin) {
    return now.getTime() > event.fecha_fin.getTime();
  }

  return toLimaDateKey(now) > toLimaDateKey(event.fecha_inicio);
}

export function getMonthRange(yearMonth: string): DomainResult<DateRange> {
  const match = YEAR_MONTH_RE.exec(yearMonth.trim());
  if (!match) {
    return failSingle(
      "mes",
      "INVALID_YEAR_MONTH",
      "El mes debe tener formato YYYY-MM.",
    );
  }

  const year = Number(match[1]);
  const month = Number(match[2]);

  const start = limaMidnightToUtc(year, month, 1);
  const endExclusive =
    month === 12
      ? limaMidnightToUtc(year + 1, 1, 1)
      : limaMidnightToUtc(year, month + 1, 1);

  return ok({ start, endExclusive });
}

export function getQuickDateRange(
  preset: QuickDatePreset,
  now: Date,
): DateRange {
  const { year, month, day, dayOfWeek } = getLimaCivilParts(now);

  switch (preset) {
    case "HOY":
      return {
        start: limaMidnightToUtc(year, month, day),
        endExclusive: limaMidnightToUtc(year, month, day + 1),
      };

    case "ESTE_FIN_DE_SEMANA": {
      if (dayOfWeek === 0) {
        return {
          start: limaMidnightToUtc(year, month, day),
          endExclusive: limaMidnightToUtc(year, month, day + 1),
        };
      }
      const daysUntilSaturday = 6 - dayOfWeek;
      return {
        start: limaMidnightToUtc(year, month, day + daysUntilSaturday),
        endExclusive: limaMidnightToUtc(year, month, day + daysUntilSaturday + 2),
      };
    }

    case "ESTE_MES":
      return {
        start: limaMidnightToUtc(year, month, 1),
        endExclusive:
          month === 12
            ? limaMidnightToUtc(year + 1, 1, 1)
            : limaMidnightToUtc(year, month + 1, 1),
      };
  }
}
