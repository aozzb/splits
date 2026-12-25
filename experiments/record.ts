import { mkdirSync, writeFileSync } from "node:fs";
import { cpus, totalmem } from "node:os";

const FOLDER = "docs/experiments";

/** Saves raw results, with what they were measured on, to docs/experiments/<name>.json. */
export function record(name: string, about: string, results: object) {
  const machine = {
    cpu: cpus()[0]!.model.trim(),
    threads: cpus().length,
    memoryGb: Math.round(totalmem() / 2 ** 30),
    node: process.version,
    database: "Postgres 17 in Docker on the same machine",
  };
  const file = { about, measuredAt: new Date().toISOString(), machine, results };
  mkdirSync(FOLDER, { recursive: true });
  writeFileSync(`${FOLDER}/${name}.json`, `${JSON.stringify(file, null, 2)}\n`);
}

export const total = (values: number[]) => values.reduce((sum, value) => sum + value, 0);
