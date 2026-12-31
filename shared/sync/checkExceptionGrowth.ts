import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { CallSite } from "$/sync/CoverageSource/CoverageSource.ts";

const POSITIONS = new Set(["line", "column"]);
const EVIDENCE = new Set([...POSITIONS, "file", "symbol", "owner"]);

function _key(options: {
  site: Readonly<CallSite>;
  omitted: ReadonlySet<string>;
}): string {
  const { site, omitted } = options;
  return JSON.stringify(
    Object.entries(site)
      .filter(([key]) => {
        return !omitted.has(key);
      })
      .sort(([left], [right]) => {
        return left.localeCompare(right);
      }),
  );
}

function _changes(options: {
  list: readonly CallSite[];
  base: readonly CallSite[];
}): {
  added: CallSite[];
  moved: Array<{ from: CallSite; to: CallSite }>;
} {
  const { list, base } = options;
  const remaining = new Map<string, CallSite[]>();
  base.forEach((site) => {
    const key = _key({ site, omitted: EVIDENCE });
    remaining.set(key, [...(remaining.get(key) ?? []), site]);
  });
  const unmatched = list.filter((site) => {
    const candidates = remaining.get(_key({ site, omitted: EVIDENCE })) ?? [];
    const exact = candidates.findIndex((candidate) => {
      return (
        _key({ site: candidate, omitted: POSITIONS }) ===
        _key({ site, omitted: POSITIONS })
      );
    });
    if (exact >= 0) {
      candidates.splice(exact, 1);
    }
    return exact < 0;
  });
  const added: CallSite[] = [];
  const moved: Array<{ from: CallSite; to: CallSite }> = [];
  unmatched.forEach((site) => {
    const previous = remaining.get(_key({ site, omitted: EVIDENCE }))?.shift();
    if (previous) {
      moved.push({ from: previous, to: site });
    } else {
      added.push(site);
    }
  });
  return { added, moved };
}

function _git(args: readonly string[]): string {
  return execFileSync("git", [...args], {
    encoding: "utf8",
    stdio: "pipe",
  }).trim();
}

function _revisions(base: string): { base: string; head: string } {
  if (_git(["rev-parse", "--is-shallow-repository"]) === "true") {
    throw new Error(
      "Cannot compare exceptions in a shallow repository. Fetch complete history, then run sync:check-growth again.",
    );
  }
  const requested = (() => {
    try {
      return _git([
        "rev-parse",
        "--verify",
        "--end-of-options",
        `${base}^{commit}`,
      ]);
    } catch {
      throw new Error(
        `Unknown base ${base}. Use a valid local branch or commit with the adopted exception list.`,
      );
    }
  })();
  const head = _git(["rev-parse", "--verify", "HEAD"]);
  try {
    return { base: _git(["merge-base", requested, head]), head };
  } catch {
    throw new Error(
      `No merge base between ${requested} and ${head}. Choose a branch or commit with shared history.`,
    );
  }
}

const KINDS = new Set([
  "query",
  "mutation",
  "procedure",
  "live",
  "local",
  "import",
  "route",
  "registered",
]);
const TRANSPORTS = new Set([
  "supabase",
  "api",
  "fetch",
  "stream",
  "storage",
  "dexie",
  "tauri",
  "sqlite",
  "client",
  "server",
  "module",
]);

function _isCallSite(entry: unknown): entry is CallSite {
  if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
    return false;
  }
  const fields: Record<string, unknown> = { ...entry };
  const {
    file,
    symbol,
    method,
    target,
    kind,
    owner,
    transport,
    line,
    column,
    command,
    nativeOnly,
    accessHelper,
    result,
    requires,
  } = fields;
  return (
    typeof file === "string" &&
    typeof symbol === "string" &&
    typeof method === "string" &&
    typeof target === "string" &&
    typeof kind === "string" &&
    KINDS.has(kind) &&
    typeof owner === "string" &&
    (transport === undefined ||
      (typeof transport === "string" && TRANSPORTS.has(transport))) &&
    (line === undefined || typeof line === "number") &&
    (column === undefined || typeof column === "number") &&
    (command === undefined || typeof command === "string") &&
    (nativeOnly === undefined || typeof nativeOnly === "boolean") &&
    (accessHelper === undefined || typeof accessHelper === "boolean") &&
    (result === undefined || typeof result === "string") &&
    (requires === undefined || requires === "editor")
  );
}

function _readList(revision: string): CallSite[] {
  const bytes = (() => {
    try {
      return _git(["show", `${revision}:shared/sync/exceptions.json`]);
    } catch {
      throw new Error(
        `Commit ${revision} has no exception list. Choose a base containing the reviewed initial list; record initial adoption separately.`,
      );
    }
  })();
  const list: unknown = JSON.parse(bytes);
  if (!Array.isArray(list) || !list.every(_isCallSite)) {
    throw new Error(
      `Invalid exception list at ${revision}. Restore a JSON array of classified operations.`,
    );
  }
  return list;
}

function _run(args: readonly string[]): void {
  if (args.length !== 2 || args[0] !== "--base" || !args[1]) {
    throw new Error("Usage: pnpm sync:check-growth --base <branch or commit>");
  }
  const revisions = _revisions(args[1]);
  console.info(`Comparing base ${revisions.base} with HEAD ${revisions.head}`);
  const base = _readList(revisions.base);
  const list = _readList(revisions.head);
  console.info(`Base ${revisions.base}: ${base.length} exceptions`);
  console.info(`HEAD ${revisions.head}: ${list.length} exceptions`);
  const changes = _changes({ list, base });
  changes.added.forEach((site) => {
    console.info(`Added ${JSON.stringify(site)}`);
  });
  changes.moved.forEach(({ from, to }) => {
    console.info(`Moved ${JSON.stringify(from)} -> ${JSON.stringify(to)}`);
  });
  checkExceptionGrowth(list, base);
  console.info("Exception counts did not grow.");
}

/** Rejects an increased occurrence count for any unmanaged operation. */
export function checkExceptionGrowth(
  list: readonly CallSite[],
  base: readonly CallSite[],
): void {
  const { added } = _changes({ list, base });
  if (added.length) {
    throw new Error(
      `Exception growth: ${added
        .map((site) => {
          return `${site.file} ${site.symbol} ${site.method} ${site.target}`;
        })
        .join(
          "; ",
        )}. Register these operations with the sync layer; do not add exceptions for new work.`,
    );
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    _run(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
