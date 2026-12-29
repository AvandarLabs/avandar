/**
 * Unit tests for `AgentHooksSync`, which renders the canonical hook
 * definition into each frontend's hook config and merges it with entries that
 * other tools own.
 */
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AgentFrontends } from "../AgentFrontends";
import { AgentHooksSync } from "../AgentHooksSync";
import type { AgentFrontend, CanonicalHooks } from "../AgentFrontends";

const REPO_ROOT = join(import.meta.dirname, "..", "..", "..");
const FRONTENDS = AgentFrontends.load(REPO_ROOT);

const CANONICAL: CanonicalHooks = {
  sessionStart: [{ id: "setup", command: 'cd "{projectRoot}" || exit 1' }],
  afterFileEdits: [{ id: "check", command: 'node "{projectRoot}/check.mjs"' }],
};

function _frontend(id: string): AgentFrontend {
  const frontend = FRONTENDS.find((candidate) => {
    return candidate.id === id;
  });
  if (!frontend) {
    throw new Error(`Unknown frontend ${id}`);
  }
  return frontend;
}

const IMPECCABLE_CODEX_GROUP = {
  matcher: "Edit|Write|apply_patch",
  hooks: [{ type: "command", command: "impeccable hook", timeout: 5 }],
};

describe("AgentHooksSync.mergeHooksConfig for grouped layouts", () => {
  it("renders Claude hooks with its project dir variable and keeps other keys", () => {
    const merged = AgentHooksSync.mergeHooksConfig({
      existing: { permissions: { allow: ["Bash(ls)"] } },
      frontend: _frontend("claude-code"),
      canonical: CANONICAL,
    });

    expect(merged).toEqual({
      permissions: { allow: ["Bash(ls)"] },
      hooks: {
        SessionStart: [
          {
            matcher: "startup|resume",
            hooks: [
              {
                type: "command",
                command:
                  'cd "$CLAUDE_PROJECT_DIR" || exit 1 # avandar-agent-hooks:setup',
              },
            ],
          },
        ],
        PostToolBatch: [
          {
            hooks: [
              {
                type: "command",
                command:
                  'node "$CLAUDE_PROJECT_DIR/check.mjs" # avandar-agent-hooks:check',
              },
            ],
          },
        ],
      },
    });
  });

  it("keeps foreign Codex groups and resolves the root through git", () => {
    const merged = AgentHooksSync.mergeHooksConfig({
      existing: { hooks: { PostToolUse: [IMPECCABLE_CODEX_GROUP] } },
      frontend: _frontend("codex"),
      canonical: CANONICAL,
    });

    expect(merged.hooks).toEqual({
      PostToolUse: [
        IMPECCABLE_CODEX_GROUP,
        {
          matcher: "Edit|Write|apply_patch",
          hooks: [
            {
              type: "command",
              command:
                'node "$(git rev-parse --show-toplevel)/check.mjs" # avandar-agent-hooks:check',
            },
          ],
        },
      ],
      SessionStart: [
        {
          matcher: "startup|resume",
          hooks: [
            {
              type: "command",
              command:
                'cd "$(git rev-parse --show-toplevel)" || exit 1 # avandar-agent-hooks:setup',
            },
          ],
        },
      ],
    });
  });

  it("replaces previously generated handlers instead of duplicating them", () => {
    const frontend = _frontend("muse");
    const firstPass = AgentHooksSync.mergeHooksConfig({
      existing: {},
      frontend,
      canonical: CANONICAL,
    });
    const secondPass = AgentHooksSync.mergeHooksConfig({
      existing: firstPass,
      frontend,
      canonical: CANONICAL,
    });

    expect(secondPass).toEqual(firstPass);
    expect(Object.keys(secondPass.hooks as object)).toEqual([
      "SessionStart",
      "PostToolBatch",
    ]);
  });

  it("drops a stale generated handler whose id no longer exists", () => {
    const stale = {
      hooks: {
        Stop: [
          {
            hooks: [
              { type: "command", command: "old # avandar-agent-hooks:gone" },
            ],
          },
        ],
      },
    };

    const merged = AgentHooksSync.mergeHooksConfig({
      existing: stale,
      frontend: _frontend("muse"),
      canonical: CANONICAL,
    });

    expect(merged.hooks).not.toHaveProperty("Stop");
  });
});

describe("AgentHooksSync.mergeHooksConfig for the Cursor layout", () => {
  it("adds only the after-edit check next to foreign entries", () => {
    const impeccableEntry = {
      command: "impeccable hook",
      matcher: "^Write$",
      timeout: 5,
    };

    const merged = AgentHooksSync.mergeHooksConfig({
      existing: { version: 1, hooks: { postToolUse: [impeccableEntry] } },
      frontend: _frontend("cursor"),
      canonical: CANONICAL,
    });

    expect(merged).toEqual({
      version: 1,
      hooks: {
        postToolUse: [
          impeccableEntry,
          {
            command:
              'node "$CURSOR_PROJECT_DIR/check.mjs" # avandar-agent-hooks:check',
            matcher: "Write",
          },
        ],
      },
    });
  });
});

describe("AgentHooksSync.mergeHooksConfig for the named layout", () => {
  it("owns one named Antigravity hook and keeps the others", () => {
    const foreign = { Stop: [{ type: "command", command: "impeccable hook" }] };

    const merged = AgentHooksSync.mergeHooksConfig({
      existing: { impeccable: foreign, avandar: { Stop: [] } },
      frontend: _frontend("antigravity"),
      canonical: CANONICAL,
    });
    const root = "$(git rev-parse --show-toplevel)";
    const checkCommand = `node "${root}/check.mjs" # avandar-agent-hooks:check`;

    expect(merged).toEqual({
      impeccable: foreign,
      avandar: {
        SessionStart: [
          {
            type: "command",
            command: `( cd "${root}" || exit 1 ) >&2; hook_status=$?; printf '{}\\n'; exit $hook_status # avandar-agent-hooks:setup`,
          },
        ],
        PostToolUse: [
          {
            matcher:
              "write_file|edit_file|write_to_file|replace_file_content|multi_replace_file_content",
            hooks: [{ type: "command", command: checkCommand }],
          },
        ],
        PostInvocation: [{ type: "command", command: checkCommand }],
      },
    });
  });
});

describe("AgentHooksSync.isInSync", () => {
  it("compares parsed configs, ignoring formatting", () => {
    const desired = { hooks: { Stop: [{ hooks: [] }] } };

    expect(
      AgentHooksSync.isInSync('{"hooks":{"Stop":[{"hooks":[]}]}}', desired),
    ).toBe(true);
    expect(AgentHooksSync.isInSync('{"hooks":{}}', desired)).toBe(false);
    expect(AgentHooksSync.isInSync(undefined, desired)).toBe(false);
  });
});
