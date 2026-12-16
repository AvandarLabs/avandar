/**
 * Unit tests for `AgentRulesSync`, which finds every `AGENTS.md` and plans the
 * sibling rule links (such as `CLAUDE.md`) that some frontends need.
 */
import { describe, expect, it } from "vitest";
import { AgentRulesSync } from "../AgentRulesSync";
import type { PathState } from "../AgentRulesSync";

function _inspectFrom(
  states: Record<string, PathState>,
): (path: string) => PathState {
  return (path) => {
    return states[path] ?? { kind: "missing" };
  };
}

describe("AgentRulesSync.findAgentsFiles", () => {
  it("keeps only files named exactly AGENTS.md, sorted", () => {
    const paths = [
      "src/views/AGENTS.md",
      "AGENTS.md",
      "docs/AGENTS.md.bak",
      "packages/NOT_AGENTS.md",
      "apps/app/AGENTS.md",
    ];

    expect(AgentRulesSync.findAgentsFiles(paths)).toEqual([
      "AGENTS.md",
      "apps/app/AGENTS.md",
      "src/views/AGENTS.md",
    ]);
  });
});

describe("AgentRulesSync.planRuleLinks", () => {
  it("plans a link next to every AGENTS.md for every link name", () => {
    const actions = AgentRulesSync.planRuleLinks({
      agentsFiles: ["AGENTS.md", "apps/app/AGENTS.md"],
      linkNames: ["CLAUDE.md"],
      inspectPath: _inspectFrom({
        "CLAUDE.md": { kind: "symlink", target: "AGENTS.md" },
      }),
    });

    expect(actions).toEqual([
      { linkPath: "CLAUDE.md", status: "ok" },
      { linkPath: "apps/app/CLAUDE.md", status: "create" },
    ]);
  });

  it("retargets a link that points somewhere else", () => {
    const actions = AgentRulesSync.planRuleLinks({
      agentsFiles: ["packages/AGENTS.md"],
      linkNames: ["CLAUDE.md"],
      inspectPath: _inspectFrom({
        "packages/CLAUDE.md": { kind: "symlink", target: "../AGENTS.md" },
      }),
    });

    expect(actions).toEqual([
      {
        linkPath: "packages/CLAUDE.md",
        status: "retarget",
        currentTarget: "../AGENTS.md",
      },
    ]);
  });

  it("reports a conflict instead of replacing a real file", () => {
    const actions = AgentRulesSync.planRuleLinks({
      agentsFiles: ["AGENTS.md"],
      linkNames: ["CLAUDE.md"],
      inspectPath: _inspectFrom({ "CLAUDE.md": { kind: "other" } }),
    });

    expect(actions).toEqual([{ linkPath: "CLAUDE.md", status: "conflict" }]);
  });

  it("plans nothing when no frontend needs a sibling link", () => {
    expect(
      AgentRulesSync.planRuleLinks({
        agentsFiles: ["AGENTS.md"],
        linkNames: [],
        inspectPath: _inspectFrom({}),
      }),
    ).toEqual([]);
  });
});
