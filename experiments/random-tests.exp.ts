import { afterAll, expect } from "vitest";
import { counts } from "./count-random";
// Importing a test file runs its tests here. Imports run in order, so counting is on by then.
import "@/domain/balances.test";
import "@/domain/money.test";
import "@/domain/splits.test";
import { record, total } from "./record";

afterAll(() => {
  const results = {
    randomTests: counts.length,
    casesInTotal: total(counts.map((row) => row.cases)),
    failures: counts.filter((row) => row.failed).length,
    tests: counts,
  };
  record(
    "4-random-tests",
    "How many random cases fast-check really ran for each property of the money code, counted by fast-check itself.",
    results,
  );
  expect(results.failures).toBe(0);
});
