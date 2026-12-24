import { expect, it } from "vitest";
import { formatDay, todayInIndia } from "./dates";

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
