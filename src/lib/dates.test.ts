import { expect, it } from "vitest";
import { formatDay, formatMoment, todayInIndia } from "./dates";

it.each([
  ["2026-12-24T18:29:59Z", "2026-12-24"],
  ["2026-12-24T18:30:00Z", "2026-12-25"], // midnight in India
])("at %s it is %s in India", (now, day) => {
  expect(todayInIndia(new Date(now))).toBe(day);
});

it("shows the year only when it differs", () => {
  expect(formatDay("2026-01-05", "2026-12-24")).toBe("5 Jan");
  expect(formatDay("2025-12-31", "2026-12-24")).toBe("31 Dec 2025");
});

it("shows the day and time in India", () => {
  const show = (iso: string) => formatMoment(new Date(iso), "2026-12-25");
  expect(show("2026-12-24T15:15:00Z")).toBe("24 Dec, 8:45 pm");
  expect(show("2026-12-24T18:35:00Z")).toBe("25 Dec, 12:05 am");
  expect(show("2025-12-24T06:30:00Z")).toBe("24 Dec 2025, 12:00 pm");
});
