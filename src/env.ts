import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.url({
    protocol: /^postgres(ql)?$/,
    error: "must be a Postgres URL (postgres://user:password@host/database)",
  }),
  // Signs the session cookie, so a short value would make sessions forgeable.
  AUTH_SECRET: z.string("is missing").min(32, "must be at least 32 characters"),
  AUTH_GOOGLE_ID: z.string("is missing").min(1, "is missing"),
  AUTH_GOOGLE_SECRET: z.string("is missing").min(1, "is missing"),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;

  // Name the variable but never echo its value: this message ends up in logs.
  const problems = result.error.issues.map(
    (issue) => `  - ${issue.path.join(".")}: ${issue.message}`,
  );
  throw new Error(
    `Invalid environment variables:\n${problems.join("\n")}\nSee .env.example for the expected values.`,
  );
}

export const env = parseEnv(process.env);
