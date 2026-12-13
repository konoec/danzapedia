import { describe, expect, it } from "vitest";
import { buildGoogleCalendarUrl, buildIcsContent } from "./calendar-export";

describe("Calendar export helpers (S4)", () => {
  const baseEvent = {
    id: "evt-123",
    titulo: "Concurso Nacional de Huaylas, Edición 2026",
    fecha_inicio: new Date("2026-08-15T15:00:00-05:00"),
    fecha_fin: null as Date | null,
    lugar: "Coliseo Wanka, Huancayo",
    descripcion: "Gran final nacional.\nIngreso desde las 2:00 PM; traer DNI.",
    url: "https://danzapedia.pe/eventos/concurso-nacional-huaylas-2026",
  };

  it("builds a valid Google Calendar template URL with America/Lima timezone and default end time when fecha_fin is omitted", () => {
    const url = buildGoogleCalendarUrl(baseEvent);
    const parsed = new URL(url);

    expect(parsed.origin + parsed.pathname).toBe("https://calendar.google.com/calendar/render");
    expect(parsed.searchParams.get("action")).toBe("TEMPLATE");
    expect(parsed.searchParams.get("text")).toBe(baseEvent.titulo);
    expect(parsed.searchParams.get("ctz")).toBe("America/Lima");
    expect(parsed.searchParams.get("location")).toBe(baseEvent.lugar);
    // 15:00-05:00 == 20:00Z, default +4h == 2026-08-16 00:00Z
    expect(parsed.searchParams.get("dates")).toBe("20260815T200000Z/20260816T000000Z");
  });

  it("uses explicit fecha_fin when provided in Google Calendar URL and .ics file", () => {
    const multiDay = {
      ...baseEvent,
      fecha_fin: new Date("2026-08-17T22:00:00-05:00"),
    };

    const gcal = new URL(buildGoogleCalendarUrl(multiDay));
    expect(gcal.searchParams.get("dates")).toBe("20260815T200000Z/20260818T030000Z");

    const ics = buildIcsContent(multiDay, new Date("2026-08-01T12:00:00Z"));
    expect(ics).toContain("BEGIN:VCALENDAR\r\n");
    expect(ics).toContain("BEGIN:VEVENT\r\n");
    expect(ics).toContain("UID:evt-123@danzapedia.pe\r\n");
    expect(ics).toContain("DTSTAMP:20260801T120000Z\r\n");
    expect(ics).toContain("DTSTART:20260815T200000Z\r\n");
    expect(ics).toContain("DTEND:20260818T030000Z\r\n");
    expect(ics).toContain("SUMMARY:Concurso Nacional de Huaylas\\, Edición 2026\r\n");
    expect(ics).toContain("LOCATION:Coliseo Wanka\\, Huancayo\r\n");
    expect(ics).toContain("DESCRIPTION:Gran final nacional.\\nIngreso desde las 2:00 PM\\; traer DNI.\r\n");
    expect(ics).toContain("URL:https://danzapedia.pe/eventos/concurso-nacional-huaylas-2026\r\n");
    expect(ics).toContain("END:VEVENT\r\nEND:VCALENDAR\r\n");
  });
});
