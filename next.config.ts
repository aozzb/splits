import type { NextConfig } from "next";
// Validates env before dev, build or start does anything else. An error thrown here exits
// the process; one thrown in instrumentation.ts only makes the server answer with errors.
import "./src/env";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Stops `next dev` from writing an AGENTS.md; CLAUDE.md already holds the project rules.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
