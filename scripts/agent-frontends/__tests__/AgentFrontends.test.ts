/**
 * Unit tests for `AgentFrontends`, the single list of supported agent
 * frontends that the skills, rules, and hooks sync scripts share.
 */
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AgentFrontends } from "../AgentFrontends";

const REPO_ROOT = join(import.meta.dirname, "..", "..", "..");

describe("AgentFrontends.load", () => {
  it("lists exactly the five supported frontends", () => {
    const frontends = AgentFrontends.load(REPO_ROOT);

    expect(
      frontends.map((frontend) => {
        return frontend.id;
      }),
    ).toEqual(["claude-code", "codex", "cursor", "antigravity", "muse"]);
  });
});

describe("AgentFrontends list helpers", () => {
  const frontends = AgentFrontends.load(REPO_ROOT);

  it("lists each project skills directory once, in config order", () => {
    expect(AgentFrontends.listSkillDirs(frontends)).toEqual([
      ".claude/skills",
      ".agents/skills",
    ]);
  });

  it("lists the `npx skills` agents, skipping frontends it cannot target", () => {
    expect(AgentFrontends.listSkillsCliAgents(frontends)).toEqual([
      "claude-code",
      "codex",
      "cursor",
      "antigravity",
    ]);
  });

  it("lists the impeccable providers, skipping frontends without one", () => {
    expect(AgentFrontends.listImpeccableProviders(frontends)).toEqual([
      "claude",
      "codex",
      "cursor",
    ]);
  });

  it("lists the sibling rule link names that frontends need", () => {
    expect(AgentFrontends.listRuleLinkNames(frontends)).toEqual(["CLAUDE.md"]);
  });
});

describe("AgentFrontends.loadCanonicalHooks", () => {
  it("defines the session start commands and the after-edit check", () => {
    const hooks = AgentFrontends.loadCanonicalHooks(REPO_ROOT);

    expect(
      hooks.sessionStart.map((hook) => {
        return hook.id;
      }),
    ).toEqual(["install-dependencies", "install-ngrok", "bootstrap-cloud-env"]);
    expect(
      hooks.afterFileEdits.map((hook) => {
        return hook.id;
      }),
    ).toEqual(["react-doctor"]);
  });
});
