/*
 * Entry point for `pnpm desktop:sqlite:check-migrations`. Exits non-zero when
 * the committed SQLite baseline differs from what `supabase/schemas/` and the
 * table manifest generate today.
 */

import { readFileSync } from "node:fs";
import {
  BASELINE_PATH,
  makeBaselineFromSchemas,
} from "../gen-sqlite-migrations/makeBaselineFromSchemas";

if (readFileSync(BASELINE_PATH, "utf8") === makeBaselineFromSchemas()) {
  console.log("[check-sqlite-migrations] clean: no drift");
} else {
  console.error(
    "[check-sqlite-migrations] drift: run `pnpm desktop:sqlite:gen-migrations` and commit the result",
  );
  process.exit(1);
}
