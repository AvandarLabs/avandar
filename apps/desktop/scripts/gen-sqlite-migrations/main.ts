/*
 * Entry point for `pnpm desktop:sqlite:gen-migrations`. Rewrites the desktop's
 * SQLite baseline from `supabase/schemas/`.
 */

import { writeFileSync } from "node:fs";
import {
  BASELINE_PATH,
  makeBaselineFromSchemas,
} from "./makeBaselineFromSchemas";

writeFileSync(BASELINE_PATH, makeBaselineFromSchemas());
console.log(`[gen-sqlite-migrations] wrote ${BASELINE_PATH}`);
