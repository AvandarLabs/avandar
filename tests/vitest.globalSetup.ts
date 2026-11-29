import path from "node:path";
import dotenv from "dotenv";

/**
 * Loads `.env.development` once in the Vitest main process before workers
 * fork, so every worker inherits the variables without re-reading the file or
 * logging dotenv banners for each test file.
 */
export default function setupVitestEnv(): void {
  dotenv.config({
    path: path.resolve(process.cwd(), ".env.development"),
    quiet: true,
  });

  // Local `.env.development` may enable product feature flags that change which
  // components mount in tests (for example FeedbackButton). E2E injects flags
  // via `ensureE2EViteFeatureFlags` instead.
  delete process.env.VITE_FEATURE_FLAGS;
}
