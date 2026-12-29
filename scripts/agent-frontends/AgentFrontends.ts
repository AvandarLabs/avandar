/**
 * Loads `agent-frontends.json`, the single list of agent frontends this repo
 * supports, and `agent-hooks.json`, the canonical hook definition. The skills,
 * rules, and hooks sync scripts all read from here, so supporting another
 * frontend is one new entry in `agent-frontends.json`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const CONFIG_RELATIVE_PATH = "scripts/agent-frontends/agent-frontends.json";
const HOOKS_RELATIVE_PATH = "scripts/agent-frontends/agent-hooks.json";

/** How a frontend's hook config file is shaped. */
export type HookLayout = "grouped" | "cursor" | "named";

/** One frontend event that a canonical hook group runs on. */
export type HookBinding = {
  event: string;
  matcher?: string;
  /** Wrap the command so it prints `{}` on stdout, as Antigravity requires. */
  printsEmptyJson?: boolean;
};

/** Canonical hook groups, keyed by when they run. */
export type HookGroupName = "sessionStart" | "afterFileEdits";

/** One supported agent frontend, as declared in `agent-frontends.json`. */
export type AgentFrontend = {
  id: string;
  displayName: string;
  skills: {
    projectDir: string;
    skillsCliAgent: string | null;
    impeccableProvider: string | null;
  };
  rules: { siblingLinkName: string | null };
  hooks: {
    configPath: string;
    layout: HookLayout;
    projectRoot: string;
    bindings: Record<HookGroupName, readonly HookBinding[]>;
  };
};

/** One canonical hook command. `{projectRoot}` is resolved per frontend. */
export type CanonicalHookCommand = { id: string; command: string };

/** The canonical hook definition from `agent-hooks.json`. */
export type CanonicalHooks = Record<
  HookGroupName,
  readonly CanonicalHookCommand[]
>;

function _readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

function _uniqueNonNull(values: ReadonlyArray<string | null>): string[] {
  const seen = new Set<string>();
  values.forEach((value) => {
    if (value !== null) {
      seen.add(value);
    }
  });
  return [...seen];
}

/** Reads every supported frontend from `agent-frontends.json`. */
function load(repoRoot: string): AgentFrontend[] {
  const config = _readJson(join(repoRoot, CONFIG_RELATIVE_PATH)) as {
    frontends: AgentFrontend[];
  };
  return config.frontends;
}

/** Reads the canonical hook definition from `agent-hooks.json`. */
function loadCanonicalHooks(repoRoot: string): CanonicalHooks {
  return _readJson(join(repoRoot, HOOKS_RELATIVE_PATH)) as CanonicalHooks;
}

/** Project skills directories, each listed once, in config order. */
function listSkillDirs(frontends: readonly AgentFrontend[]): string[] {
  return _uniqueNonNull(
    frontends.map((frontend) => {
      return frontend.skills.projectDir;
    }),
  );
}

/** `npx skills add --agent` names for frontends that tool can target. */
function listSkillsCliAgents(frontends: readonly AgentFrontend[]): string[] {
  return _uniqueNonNull(
    frontends.map((frontend) => {
      return frontend.skills.skillsCliAgent;
    }),
  );
}

/** `npx impeccable install --providers` names for frontends that have one. */
function listImpeccableProviders(
  frontends: readonly AgentFrontend[],
): string[] {
  return _uniqueNonNull(
    frontends.map((frontend) => {
      return frontend.skills.impeccableProvider;
    }),
  );
}

/** Sibling link names (such as `CLAUDE.md`) needed next to each AGENTS.md. */
function listRuleLinkNames(frontends: readonly AgentFrontend[]): string[] {
  return _uniqueNonNull(
    frontends.map((frontend) => {
      return frontend.rules.siblingLinkName;
    }),
  );
}

/** Shared agent frontends configuration. */
export const AgentFrontends = {
  /** Config relative path exposed by `AgentFrontends`. */
  CONFIG_RELATIVE_PATH,
  /** Hooks relative path exposed by `AgentFrontends`. */
  HOOKS_RELATIVE_PATH,
  /** Load exposed by `AgentFrontends`. */
  load,
  /** Loads canonical hooks. */
  loadCanonicalHooks,
  /** Lists skill dirs. */
  listSkillDirs,
  /** Lists skills CLI agents. */
  listSkillsCliAgents,
  /** Lists impeccable providers. */
  listImpeccableProviders,
  /** Lists rule link names. */
  listRuleLinkNames,
};
