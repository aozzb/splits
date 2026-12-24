import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  formatPaise,
  formatPercent,
  MAX_AMOUNT_PAISE,
  parsePercent,
  parseRupees,
  parseShares,
} from "./money";

const RUNS = { numRuns: 1000 };

describe("parseRupees", () => {
  it.each([
    ["0", 0],
    ["4.35", 435], // 4.35 * 100 is 434.99999999999994
    ["1.1", 110],
    ["0.01", 1],
    [".5", 50],
    ["100.", 10_000],
    ["007", 700],
    [" ₹ 1,23,456.50 ", 12_345_650],
    ["₹1,23,456.50", 12_345_650],
    ["123,456.50", 12_345_650],
    ["1,234", 123_400],
    ["10,00,00,000", MAX_AMOUNT_PAISE],
  ])("reads %j as %i paise", (input, value) => {
    expect(parseRupees(input)).toEqual({ ok: true, value });
  });

  it.each([
    ["", "empty"],
    ["  ", "empty"],
    ["₹", "empty"],
    ["abc", "invalid"],
    [".", "invalid"],
    ["-5", "invalid"],
    ["\u22125", "invalid"],
    ["+5", "invalid"],
    ["1e5", "invalid"],
    ["0x10", "invalid"],
    ["Infinity", "invalid"],
    ["1.2.3", "invalid"],
    ["1,50", "invalid"],
    ["1,2,3", "invalid"],
    [",100", "invalid"],
    ["1,000,00", "invalid"],
    ["1.2,3", "invalid"],
    ["1 000", "invalid"],
    ["१००", "invalid"],
    ["1.234", "too_many_decimals"],
    ["1.500", "too_many_decimals"],
    ["10,00,00,000.01", "too_large"],
    ["9".repeat(400), "too_large"],
  ])("rejects %j as %s", (input, reason) => {
    expect(parseRupees(input)).toEqual({ ok: false, reason });
  });
});

describe("parsePercent", () => {
  it.each([
    ["33.33", 3333],
    ["33.33%", 3333],
    ["12.5 %", 1250],
    ["100", 10_000],
    ["0", 0],
  ])("reads %j as %i hundredths", (input, value) => {
    expect(parsePercent(input)).toEqual({ ok: true, value });
  });

  it.each([
    ["", "empty"],
    ["%", "empty"],
    ["33.333", "too_many_decimals"],
    ["100.01", "too_large"],
    ["-1", "invalid"],
  ])("rejects %j as %s", (input, reason) => {
    expect(parsePercent(input)).toEqual({ ok: false, reason });
  });
});

describe("parseShares", () => {
  it.each([
    ["0", 0],
    [" 2 ", 2],
    ["1000", 1000],
  ])("reads %j as %i", (input, value) => {
    expect(parseShares(input)).toEqual({ ok: true, value });
  });

  it.each([
    ["", "empty"],
    ["1.5", "invalid"],
    ["-1", "invalid"],
    ["1001", "too_large"],
  ])("rejects %j as %s", (input, reason) => {
    expect(parseShares(input)).toEqual({ ok: false, reason });
  });
});

describe("formatPaise", () => {
  it.each([
    [0, "₹0.00"],
    [1, "₹0.01"],
    [123_450, "₹1,234.50"],
    [12_345_650, "₹1,23,456.50"],
    [MAX_AMOUNT_PAISE, "₹10,00,00,000.00"],
    [-80_000, "\u2212₹800.00"],
    [Number.MAX_SAFE_INTEGER, "₹9,00,71,99,25,47,409.91"],
  ])("shows %i as %s", (paise, expected) => {
    expect(formatPaise(paise)).toBe(expected);
  });

  it.each([
    [245_000, "+₹2,450.00"],
    [-80_000, "\u2212₹800.00"],
    [0, "₹0.00"],
  ])("shows the balance %i as %s", (paise, expected) => {
    expect(formatPaise(paise, { signed: true })).toBe(expected);
  });

  it.each([0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])("refuses %d", (value) => {
    expect(() => formatPaise(value)).toThrow(RangeError);
  });

  it("is read back as the same amount", async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: MAX_AMOUNT_PAISE }), (paise) => {
        expect(parseRupees(formatPaise(paise))).toEqual({ ok: true, value: paise });
      }),
      RUNS,
    );
  });
});

describe("formatPercent", () => {
  it.each([
    [0, "0%"],
    [1, "0.01%"],
    [1250, "12.50%"],
    [3333, "33.33%"],
    [10_000, "100%"],
  ])("shows %i as %s", (hundredths, expected) => {
    expect(formatPercent(hundredths)).toBe(expected);
    expect(parsePercent(expected)).toEqual({ ok: true, value: hundredths });
  });
});
