/**
 * Plans the per-frontend rule files that sit next to each `AGENTS.md`. Most
 * frontends read `AGENTS.md` natively. A frontend that reads a different file
 * name (Claude Code reads `CLAUDE.md`) gets a sibling symlink to `AGENTS.md`.
 */
import { basename, dirname, join } from "node:path";

const AGENTS_FILE_NAME = "AGENTS.md";

/** What currently exists at a path, as reported by the caller's probe. */
export type PathState =
  | { kind: "missing" }
  | { kind: "symlink"; target: string }
  | { kind: "other" };

/** What the sync must do for one sibling rule link. */
export type RuleLinkAction =
  | { linkPath: string; status: "ok" | "create" | "conflict" }
  | { linkPath: string; status: "retarget"; currentTarget: string };

/** Keeps only repo-relative paths whose file name is exactly `AGENTS.md`. */
function findAgentsFiles(paths: readonly string[]): string[] {
  return paths
    .filter((path) => {
      return basename(path) === AGENTS_FILE_NAME;
    })
    .sort();
}

function _actionFor({
  linkPath,
  state,
}: {
  linkPath: string;
  state: PathState;
}): RuleLinkAction {
  if (state.kind === "missing") {
    return { linkPath, status: "create" };
  }
  if (state.kind === "other") {
    return { linkPath, status: "conflict" };
  }
  if (state.target === AGENTS_FILE_NAME) {
    return { linkPath, status: "ok" };
  }
  return { linkPath, status: "retarget", currentTarget: state.target };
}

/**
 * Plans one sibling link per `AGENTS.md` per link name. Each link points at
 * the `AGENTS.md` in its own directory.
 */
function planRuleLinks(options: {
  agentsFiles: readonly string[];
  linkNames: readonly string[];
  inspectPath: (path: string) => PathState;
}): RuleLinkAction[] {
  return options.agentsFiles.flatMap((agentsFile) => {
    const directory = dirname(agentsFile);
    return options.linkNames.map((linkName) => {
      const linkPath = directory === "." ? linkName : join(directory, linkName);
      return _actionFor({
        linkPath,
        state: options.inspectPath(linkPath),
      });
    });
  });
}

/** Shared agent rules sync configuration. */
export const AgentRulesSync = {
  /** Agents file name exposed by `AgentRulesSync`. */
  AGENTS_FILE_NAME,
  /** Finds agents files. */
  findAgentsFiles,
  /** Plan rule links exposed by `AgentRulesSync`. */
  planRuleLinks,
};
