import { expect, it } from "vitest";
import { timeAgo, timeLeft } from "./time";

const now = new Date("2026-12-24T12:00:00Z");
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

it.each([
  [-5000, "just now"], // the database clock can be slightly ahead of ours
  [59_999, "just now"],
  [MIN, "1m ago"],
  [59 * MIN, "59m ago"],
  [120 * MIN, "2h ago"],
  [DAY, "yesterday"],
  [2 * DAY, "2 days ago"],
  [29 * DAY, "29 days ago"],
  [30 * DAY, "1 month ago"],
  [65 * DAY, "2 months ago"],
  [364 * DAY, "12 months ago"],
  [365 * DAY, "1 year ago"],
])("timeAgo %i ms → %s", (ms, expected) => {
  expect(timeAgo(new Date(now.getTime() - ms), now)).toBe(expected);
});

it.each([
  [7 * DAY - 1000, "7 days"],
  [DAY, "1 day"],
  [DAY - 1, "less than a day"],
])("timeLeft %i ms → %s", (ms, expected) => {
  expect(timeLeft(new Date(now.getTime() + ms), now)).toBe(expected);
});
