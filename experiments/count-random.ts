import * as fc from "fast-check";
import { expect } from "vitest";

export const counts: { test: string; cases: number; failed: boolean }[] = [];

// Only listens. fast-check still reports failures itself.
fc.installGlobalPlugin(() => ({
  onAllRunsComplete: (details: fc.RunDetails<unknown>) => {
    counts.push({
      test: expect.getState().currentTestName ?? "unknown",
      cases: details.numRuns,
      failed: details.failed,
    });
  },
}));
