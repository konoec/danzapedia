import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import {
  formatLimaDateTimeInput,
  parseLimaDateTimeInput,
  sanitizeAdminNextPath,
} from "@/infrastructure/http/admin-action-executor";
import { proxy } from "@/proxy";

describe("T5 — Admin form helpers, Lima datetime parsing, and open-redirect hardening", () => {
  it("parses and formats America/Lima (UTC-5) datetime-local values and rejects invalid calendar dates", () => {
    expect(parseLimaDateTimeInput("")).toBeNull();
    expect(parseLimaDateTimeInput("   ")).toBeNull();
    expect(parseLimaDateTimeInput(null)).toBeNull();

    expect(parseLimaDateTimeInput("not-a-date")).toBe("INVALID");
    expect(parseLimaDateTimeInput("2026-02-30T10:00")).toBe("INVALID");

    const parsed = parseLimaDateTimeInput("2026-07-28T09:15");
    expect(parsed).toBeInstanceOf(Date);
    expect((parsed as Date).toISOString()).toBe("2026-07-28T14:15:00.000Z");
    expect(formatLimaDateTimeInput(parsed as Date)).toBe("2026-07-28T09:15");
    expect(formatLimaDateTimeInput(null)).toBe("");
  });

  it("blocks open redirects in sanitizeAdminNextPath and preserves safe admin paths", () => {
    expect(sanitizeAdminNextPath("https://evil.example/phish")).toBe(
      "/admin/eventos",
    );
    expect(sanitizeAdminNextPath("//evil.example/admin")).toBe("/admin/eventos");
    expect(sanitizeAdminNextPath("/")).toBe("/admin/eventos");
    expect(sanitizeAdminNextPath("/admin/login")).toBe("/admin/eventos");
    expect(sanitizeAdminNextPath("/admin/eventos/abc-123?estado=BORRADOR")).toBe(
      "/admin/eventos/abc-123?estado=BORRADOR",
    );
  });

  it("preserves query strings on proxy redirect and passes through when session cookie exists", () => {
    const reqWithQuery = new NextRequest(
      "http://localhost:3000/admin/eventos?estado=BORRADOR",
    );
    const redirected = proxy(reqWithQuery);
    expect(redirected.status).toBe(307);
    expect(redirected.headers.get("location")).toBe(
      "http://localhost:3000/admin/login?next=%2Fadmin%2Feventos%3Festado%3DBORRADOR",
    );

    const authedReq = new NextRequest("http://localhost:3000/admin/eventos", {
      headers: { cookie: "better-auth.session_token=mock-token" },
    });
    const passed = proxy(authedReq);
    expect(passed.status).toBe(200);
  });
});
