import { spawnSync } from "node:child_process";

const BASE_EXCLUDE_ARGS = [
  "--exclude",
  "agent-skills/**",
  "--exclude",
  "apps/**",
  "--exclude",
  "packages/**",
  "--exclude",
  "shared/lib/**",
];

const RAW_ARGS = process.argv.slice(2);
const EXTRA_ARGS = RAW_ARGS[0] === "--" ? RAW_ARGS.slice(1) : RAW_ARGS;

function _hasPositionalFilter(args: readonly string[]): boolean {
  let skipNextValue = false;
  return args.some((arg) => {
    if (skipNextValue) {
      skipNextValue = false;
      return false;
    }
    if (arg === "--shard" || arg === "--reporter" || arg === "--project") {
      skipNextValue = true;
      return false;
    }
    return !arg.startsWith("-");
  });
}

function _runVitest(args: readonly string[]): number {
  const result = spawnSync(
    "pnpm",
    ["exec", "vitest", "run", ...args, ...BASE_EXCLUDE_ARGS, ...EXTRA_ARGS],
    { stdio: "inherit" },
  );
  if (result.error) {
    console.error(result.error);
    return 1;
  }
  return result.status ?? 1;
}

if (_hasPositionalFilter(EXTRA_ARGS)) {
  process.exit(_runVitest([]));
}

// Vitest 3's forks pool uses one `isolateWorkers` flag per process, so pure
// non-isolated projects and isolated mock/stateful projects run in two passes
// while forwarding CLI flags (such as `--shard=1/2`) to both.
console.log("\n==> Frontend tests (shared non-isolated pools)");
const sharedStatus = _runVitest([
  "--no-isolate",
  "--project=node-shared",
  "--project=dom-shared",
]);
if (sharedStatus !== 0) {
  process.exit(sharedStatus);
}

console.log("\n==> Frontend tests (isolated pools)");
process.exit(_runVitest(["--project=node-isolated", "--project=dom-isolated"]));
