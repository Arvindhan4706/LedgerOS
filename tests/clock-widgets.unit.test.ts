import { describe, expect, it } from "vitest";
import {
  WIDGET_CATALOG,
  createDefaultWidget,
  formatClockParts,
  getCityTimeInfo,
  getDefaultDashboardWidgets,
  toBinaryTime,
  toWordClockText,
} from "@/lib/clock-widgets";

describe("Clock & Time Widget Collection", () => {
  it("provides all 8 clock types and 4 time-management widgets", () => {
    const clocks = WIDGET_CATALOG.filter((w) => w.category === "clock");
    const timers = WIDGET_CATALOG.filter((w) => w.category === "timer");
    expect(clocks).toHaveLength(8);
    expect(timers).toHaveLength(4);
  });

  it("formats 12-hour and 24-hour clock parts accurately", () => {
    const d = new Date("2026-12-09T17:05:09Z");
    const p12 = formatClockParts(d, { hourFormat: "12", timeZone: "UTC" });
    expect(p12.hours).toBe("05");
    expect(p12.minutes).toBe("05");
    expect(p12.seconds).toBe("09");
    expect(p12.period).toBe("PM");

    const p24 = formatClockParts(d, { hourFormat: "24", timeZone: "UTC" });
    expect(p24.hours).toBe("17");
    expect(p24.period).toBe("");
  });

  it("generates accurate Word Clock text", () => {
    expect(toWordClockText(new Date(2026, 0, 1, 5, 10))).toBe("IT IS TEN PAST FIVE");
    expect(toWordClockText(new Date(2026, 0, 1, 5, 15))).toBe("IT IS QUARTER PAST FIVE");
    expect(toWordClockText(new Date(2026, 0, 1, 5, 30))).toBe("IT IS HALF PAST FIVE");
    expect(toWordClockText(new Date(2026, 0, 1, 5, 45))).toBe("IT IS QUARTER TO SIX");
    expect(toWordClockText(new Date(2026, 0, 1, 12, 0))).toBe("IT IS TWELVE O'CLOCK");
  });

  it("converts hours, minutes, and seconds to binary arrays", () => {
    const bin = toBinaryTime(new Date(2026, 0, 1, 5, 10, 3));
    expect(bin.hours).toEqual([false, false, true, false, true]); // 5 = 00101
    expect(bin.minutes).toEqual([false, false, true, false, true, false]); // 10 = 001010
    expect(bin.seconds).toEqual([false, false, false, false, true, true]); // 3 = 000011
  });

  it("formats World Clock city time and UTC offset using Intl", () => {
    const d = new Date("2026-12-09T12:00:00Z");
    const kolkata = getCityTimeInfo(d, "Asia/Kolkata");
    expect(kolkata.time).toContain("05:30");
    expect(kolkata.offset).toContain("GMT+5:30");
  });

  it("creates sensible default widgets", () => {
    const defaults = getDefaultDashboardWidgets();
    expect(defaults.length).toBeGreaterThanOrEqual(3);
    const world = createDefaultWidget("world");
    expect(world.cities?.length).toBeGreaterThanOrEqual(3);
  });
});
