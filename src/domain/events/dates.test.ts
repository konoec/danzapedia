import { describe, expect, it } from "vitest";
import {
  buildAgendaList,
  buildMonthlyCalendarMap,
  getCalendarDayKeys,
  getMonthRange,
  getQuickDateRange,
  isEventPast,
  toLimaDateKey,
  validateEventDates,
} from "./dates";

describe("Event date rules in America/Lima (S4)", () => {
  describe("toLimaDateKey", () => {
    it("converts UTC timestamps near midnight to America/Lima (UTC-5) calendar day", () => {
      // 2026-07-19 03:30 UTC == 2026-07-18 22:30 America/Lima
      expect(toLimaDateKey(new Date("2026-07-19T03:30:00.000Z"))).toBe("2026-07-18");
      // 2026-07-19 05:00 UTC == 2026-07-19 00:00 America/Lima
      expect(toLimaDateKey(new Date("2026-07-19T05:00:00.000Z"))).toBe("2026-07-19");
    });
  });

  describe("validateEventDates", () => {
    it("allows a single-day event with fecha_inicio and omitted fecha_fin", () => {
      const start = new Date("2026-08-15T19:00:00-05:00");
      const res = validateEventDates(start, null);
      expect(res).toEqual({ ok: true, value: { fecha_inicio: start, fecha_fin: null } });
    });

    it("accepts fecha_fin strictly after fecha_inicio", () => {
      const start = new Date("2026-08-15T14:00:00-05:00");
      const end = new Date("2026-08-17T22:00:00-05:00");
      const res = validateEventDates(start, end);
      expect(res).toEqual({ ok: true, value: { fecha_inicio: start, fecha_fin: end } });
    });

    it("rejects fecha_fin equal to or earlier than fecha_inicio", () => {
      const start = new Date("2026-08-15T14:00:00-05:00");

      const equalRes = validateEventDates(start, new Date(start.getTime()));
      expect(equalRes.ok).toBe(false);
      if (!equalRes.ok) {
        expect(equalRes.errors[0]?.code).toBe("FECHA_FIN_NOT_AFTER_INICIO");
      }

      const earlierRes = validateEventDates(start, new Date("2026-08-15T13:59:59-05:00"));
      expect(earlierRes.ok).toBe(false);
      if (!earlierRes.ok) {
        expect(earlierRes.errors[0]?.code).toBe("FECHA_FIN_NOT_AFTER_INICIO");
      }
    });

    it("rejects fecha_fin when fecha_inicio is missing", () => {
      const res = validateEventDates(null, new Date("2026-08-16T10:00:00-05:00"));
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.errors[0]?.code).toBe("FECHA_FIN_WITHOUT_INICIO");
      }
    });
  });

  describe("Calendar expansion vs Agenda deduplication", () => {
    it("places a single-day event (no fecha_fin) ONLY on its America/Lima start day", () => {
      const start = new Date("2026-09-12T21:00:00-05:00");
      expect(getCalendarDayKeys(start, null)).toEqual(["2026-09-12"]);
    });

    it("expands a multi-day event across every day in Monthly Calendar but shows it ONCE in Agenda", () => {
      const multiDay = {
        id: "ev-multi",
        fecha_inicio: new Date("2026-09-18T15:00:00-05:00"),
        fecha_fin: new Date("2026-09-20T23:00:00-05:00"),
      };
      const singleDay = {
        id: "ev-single",
        fecha_inicio: new Date("2026-09-19T18:00:00-05:00"),
        fecha_fin: null,
      };

      expect(getCalendarDayKeys(multiDay.fecha_inicio, multiDay.fecha_fin)).toEqual([
        "2026-09-18",
        "2026-09-19",
        "2026-09-20",
      ]);

      const calendar = buildMonthlyCalendarMap([singleDay, multiDay], "2026-09");
      expect(calendar["2026-09-18"]?.map((e) => e.id)).toEqual(["ev-multi"]);
      expect(calendar["2026-09-19"]?.map((e) => e.id)).toEqual(["ev-multi", "ev-single"]);
      expect(calendar["2026-09-20"]?.map((e) => e.id)).toEqual(["ev-multi"]);

      const monthRange = getMonthRange("2026-09");
      expect(monthRange.ok).toBe(true);
      if (monthRange.ok) {
        const agenda = buildAgendaList([singleDay, multiDay], monthRange.value);
        expect(agenda.map((e) => e.id)).toEqual(["ev-multi", "ev-single"]);
      }
    });

    it("includes a multi-day event spanning across month boundaries only on days belonging to the requested month", () => {
      const crossMonth = {
        id: "ev-cross",
        fecha_inicio: new Date("2026-09-30T16:00:00-05:00"),
        fecha_fin: new Date("2026-10-02T22:00:00-05:00"),
      };

      const octCalendar = buildMonthlyCalendarMap([crossMonth], "2026-10");
      expect(Object.keys(octCalendar)).toEqual(["2026-10-01", "2026-10-02"]);
    });
  });

  describe("Derived past status (no persisted FINALIZADO state)", () => {
    it("keeps a single-day event active throughout its Lima start day and marks it past on the next Lima day", () => {
      const event = {
        fecha_inicio: new Date("2026-10-10T15:00:00-05:00"),
        fecha_fin: null,
      };

      expect(isEventPast(event, new Date("2026-10-10T23:59:59-05:00"))).toBe(false);
      expect(isEventPast(event, new Date("2026-10-11T00:00:00-05:00"))).toBe(true);
    });

    it("marks a multi-day event past strictly after fecha_fin", () => {
      const event = {
        fecha_inicio: new Date("2026-10-10T10:00:00-05:00"),
        fecha_fin: new Date("2026-10-12T21:00:00-05:00"),
      };

      expect(isEventPast(event, new Date("2026-10-12T20:59:59-05:00"))).toBe(false);
      expect(isEventPast(event, new Date("2026-10-12T21:00:01-05:00"))).toBe(true);
    });
  });

  describe("Quick filter date ranges (America/Lima)", () => {
    it("computes HOY, ESTE_FIN_DE_SEMANA, and ESTE_MES in America/Lima", () => {
      // Wednesday 2026-07-15 22:00 Lima == 2026-07-16 03:00 UTC
      const wednesdayNight = new Date("2026-07-16T03:00:00.000Z");

      const hoy = getQuickDateRange("HOY", wednesdayNight);
      expect(hoy.start.toISOString()).toBe("2026-07-15T05:00:00.000Z");
      expect(hoy.endExclusive.toISOString()).toBe("2026-07-16T05:00:00.000Z");

      // Weekend of 2026-07-15 (Wed) -> Sat 2026-07-18 to Mon 2026-07-20 00:00 Lima
      const weekend = getQuickDateRange("ESTE_FIN_DE_SEMANA", wednesdayNight);
      expect(weekend.start.toISOString()).toBe("2026-07-18T05:00:00.000Z");
      expect(weekend.endExclusive.toISOString()).toBe("2026-07-20T05:00:00.000Z");

      // On Sunday 2026-07-19 -> covers Sunday 2026-07-19 only (until Mon 2026-07-20)
      const sunday = new Date("2026-07-19T15:00:00.000Z");
      const sundayWeekend = getQuickDateRange("ESTE_FIN_DE_SEMANA", sunday);
      expect(sundayWeekend.start.toISOString()).toBe("2026-07-19T05:00:00.000Z");
      expect(sundayWeekend.endExclusive.toISOString()).toBe("2026-07-20T05:00:00.000Z");

      const month = getQuickDateRange("ESTE_MES", wednesdayNight);
      expect(month.start.toISOString()).toBe("2026-07-01T05:00:00.000Z");
      expect(month.endExclusive.toISOString()).toBe("2026-08-01T05:00:00.000Z");
    });

    it("validates YYYY-MM format in getMonthRange", () => {
      expect(getMonthRange("2026-13").ok).toBe(false);
      expect(getMonthRange("26-07").ok).toBe(false);
      const valid = getMonthRange("2026-12");
      expect(valid.ok).toBe(true);
      if (valid.ok) {
        expect(valid.value.start.toISOString()).toBe("2026-12-01T05:00:00.000Z");
        expect(valid.value.endExclusive.toISOString()).toBe("2027-01-01T05:00:00.000Z");
      }
    });
  });
});
