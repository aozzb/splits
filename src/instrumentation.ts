// next.config.ts already validates env for dev, build and `next start`. Vercel's functions
// don't run that file, so this repeats the check whenever a server instance starts.
export async function register() {
  await import("./env");
}
