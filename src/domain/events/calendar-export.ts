import { LIMA_TIMEZONE } from "./dates";

const DEFAULT_SINGLE_DAY_DURATION_MS = 4 * 60 * 60 * 1000;

export interface CalendarExportEvent {
  id: string;
  titulo: string;
  fecha_inicio: Date;
  fecha_fin?: Date | null;
  lugar?: string | null;
  descripcion?: string | null;
  url?: string | null;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatUtcCompact(date: Date): string {
  return (
    `${date.getUTCFullYear()}` +
    `${pad2(date.getUTCMonth() + 1)}` +
    `${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}` +
    `${pad2(date.getUTCMinutes())}` +
    `${pad2(date.getUTCSeconds())}Z`
  );
}

function resolveEndDate(event: CalendarExportEvent): Date {
  if (event.fecha_fin && event.fecha_fin.getTime() > event.fecha_inicio.getTime()) {
    return event.fecha_fin;
  }
  return new Date(event.fecha_inicio.getTime() + DEFAULT_SINGLE_DAY_DURATION_MS);
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

export function buildGoogleCalendarUrl(event: CalendarExportEvent): string {
  const endDate = resolveEndDate(event);
  const url = new URL("https://calendar.google.com/calendar/render");

  url.searchParams.set("action", "TEMPLATE");
  url.searchParams.set("text", event.titulo);
  url.searchParams.set(
    "dates",
    `${formatUtcCompact(event.fecha_inicio)}/${formatUtcCompact(endDate)}`,
  );
  url.searchParams.set("ctz", LIMA_TIMEZONE);

  if (event.lugar) {
    url.searchParams.set("location", event.lugar);
  }

  const detailParts: string[] = [];
  if (event.descripcion) {
    detailParts.push(event.descripcion);
  }
  if (event.url) {
    detailParts.push(event.url);
  }
  if (detailParts.length > 0) {
    url.searchParams.set("details", detailParts.join("\n\n"));
  }

  return url.toString();
}

export function buildIcsContent(
  event: CalendarExportEvent,
  dtstamp: Date = new Date(),
): string {
  const endDate = resolveEndDate(event);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Danzapedia//Calendario Folclorico del Peru//ES",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${event.id}@danzapedia.pe`,
    `DTSTAMP:${formatUtcCompact(dtstamp)}`,
    `DTSTART:${formatUtcCompact(event.fecha_inicio)}`,
    `DTEND:${formatUtcCompact(endDate)}`,
    `SUMMARY:${escapeIcsText(event.titulo)}`,
  ];

  if (event.lugar) {
    lines.push(`LOCATION:${escapeIcsText(event.lugar)}`);
  }
  if (event.descripcion) {
    lines.push(`DESCRIPTION:${escapeIcsText(event.descripcion)}`);
  }
  if (event.url) {
    lines.push(`URL:${event.url}`);
  }

  lines.push("END:VEVENT", "END:VCALENDAR", "");
  return lines.join("\r\n");
}
