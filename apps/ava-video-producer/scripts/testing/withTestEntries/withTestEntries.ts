import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { TestGroup } from "../makeTestGroups/makeTestGroups";

const LOADER = new URL("../loadTestGroup/loadTestGroup.ts", import.meta.url);

/**
 * Calls `run` with one entry for each group of test files, for Node to run
 * in a process each. A file that runs alone in Node's own way is its own
 * entry. For others the entry is a temporary module that loads the group.
 * The tests keep their names and report the lines of their own files.
 */
export function withTestEntries<Result>({
  root,
  groups,
  run,
}: Readonly<{
  root: string;
  groups: readonly TestGroup[];
  /** Runs Node on the entries and returns when it is done. */
  run: (entries: readonly string[]) => Result;
}>): Result {
  const directory = mkdtempSync(path.join(os.tmpdir(), "producer-tests-"));
  try {
    return run(
      groups.map(({ files, react }, index) => {
        if (files.length === 1 && react === "development") {
          return path.resolve(root, files[0]);
        }
        const urls = files.map((file) => {
          return pathToFileURL(path.resolve(root, file)).href;
        });
        const entry = path.join(directory, `group-${index}.mjs`);
        writeFileSync(
          entry,
          `import { loadTestGroup } from ${JSON.stringify(LOADER.href)};
await loadTestGroup(${JSON.stringify({ files: urls, react }, undefined, 2)});
`,
        );
        return entry;
      }),
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
