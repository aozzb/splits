import { expect, it } from "vitest";
import { initials } from "./initials";

it.each([
  ["Aanya Nair", "AN"],
  ["  Rohan  Kumar Bose ", "RB"],
  ["Kabir", "KA"],
  ["K", "K"],
  [null, "SO"],
  ["   ", "SO"],
])("%s → %s", (name, expected) => {
  expect(initials(name, "someone@example.com")).toBe(expected);
});
