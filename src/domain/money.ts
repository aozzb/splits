// Money is a whole number of paise everywhere. Text becomes an integer digit by digit and
// never passes through a decimal number: in JavaScript, 4.35 * 100 is 434.99999999999994.

/** ₹10 crore. Catches typing mistakes and keeps totals far inside the exact integer range. */
export const MAX_AMOUNT_PAISE = 10_000_000_000;
/** 100.00%, counted in hundredths of a percent. */
export const FULL_PERCENT = 10_000;
export const MAX_SHARES = 1_000;

export type ParseResult =
  | { ok: true; value: number }
  | { ok: false; reason: "empty" | "invalid" | "too_many_decimals" | "too_large" };

// Plain digits, Indian grouping (1,23,456) or Western grouping (123,456). Any other comma is
// an error: "1,50" could mean 1.50 or 150, and guessing wrong costs someone money.
const WHOLE_NUMBER = /^(?:\d+|\d{1,2}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+)$/;

/** Reads a number with up to two decimals as a count of hundredths: "12.5" → 1250. */
function parseHundredths(text: string, max: number): ParseResult {
  if (text === "") return { ok: false, reason: "empty" };
  const [whole = "", decimals = "", ...rest] = text.split(".");
  if (rest.length > 0 || whole + decimals === "") return { ok: false, reason: "invalid" };
  if (whole !== "" && !WHOLE_NUMBER.test(whole)) return { ok: false, reason: "invalid" };
  if (!/^\d*$/.test(decimals)) return { ok: false, reason: "invalid" };
  if (decimals.length > 2) return { ok: false, reason: "too_many_decimals" };

  const value = Number(whole.replaceAll(",", "") + decimals.padEnd(2, "0"));
  return value > max ? { ok: false, reason: "too_large" } : { ok: true, value };
}

/** "₹1,23,456.50" → 12345650 paise. Zero is allowed, because one person's part can be zero. */
export function parseRupees(input: string): ParseResult {
  return parseHundredths(input.trim().replace(/^₹\s*/, ""), MAX_AMOUNT_PAISE);
}

/** "33.33" or "33.33%" → 3333 hundredths of a percent. */
export function parsePercent(input: string): ParseResult {
  return parseHundredths(input.trim().replace(/\s*%$/, ""), FULL_PERCENT);
}

/** "2" → 2. Shares are whole numbers. */
export function parseShares(input: string): ParseResult {
  const text = input.trim();
  if (text === "") return { ok: false, reason: "empty" };
  if (!/^\d+$/.test(text)) return { ok: false, reason: "invalid" };
  const value = Number(text);
  return value > MAX_SHARES ? { ok: false, reason: "too_large" } : { ok: true, value };
}

const indianGrouping = new Intl.NumberFormat("en-IN");

/** 12345650 → "₹1,23,456.50". With `signed`, a positive amount gets a "+", as balances need. */
export function formatPaise(paise: number, { signed = false } = {}): string {
  if (!Number.isSafeInteger(paise)) throw new RangeError(`Not a whole number of paise: ${paise}`);
  const size = Math.abs(paise);
  const remainder = size % 100;
  // Subtracting the remainder first makes this division exact.
  const rupees = indianGrouping.format((size - remainder) / 100);
  const sign = paise < 0 ? "\u2212" : signed && paise > 0 ? "+" : "";
  return `${sign}₹${rupees}.${String(remainder).padStart(2, "0")}`;
}

/** 3333 → "33.33%", 2500 → "25%". Takes hundredths of a percent. */
export function formatPercent(hundredths: number): string {
  if (!Number.isSafeInteger(hundredths)) throw new RangeError(`Not whole: ${hundredths}`);
  const decimals = hundredths % 100;
  const whole = (hundredths - decimals) / 100;
  return decimals === 0 ? `${whole}%` : `${whole}.${String(decimals).padStart(2, "0")}%`;
}
