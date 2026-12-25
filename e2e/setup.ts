import { openTestDb } from "../src/test/db";
import { DATABASE_NAME } from "./settings";

/** Runs once before the tests: starts from an empty database with every migration applied. */
export default async function setup() {
  const { close } = await openTestDb(DATABASE_NAME);
  await close();
}
