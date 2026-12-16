/**
 * Unit tests for the React Doctor agent hook's payload parsing and output
 * shapes, one per supported frontend.
 */
import { describe, expect, it } from "vitest";
import { decideHookAction, formatHookOutput } from "../hooks/react-doctor.mjs";

function _parseOutput({
  format,
  message,
}: {
  format: Parameters<typeof formatHookOutput>[0];
  message: string;
}): unknown {
  const output = formatHookOutput(format, message);
  if (output === null) {
    throw new Error("Expected hook output");
  }
  return JSON.parse(output);
}

describe("decideHookAction", () => {
  it("scans a Claude Code or Muse batch that edited a file", () => {
    expect(
      decideHookAction({
        hook_event_name: "PostToolBatch",
        tool_calls: [{ tool_name: "Read" }, { tool_name: "edit_file" }],
      }),
    ).toEqual({ action: "scan", format: "post-tool-batch" });
  });

  it("skips a batch without file edits", () => {
    expect(
      decideHookAction({
        hook_event_name: "PostToolBatch",
        tool_calls: [{ tool_name: "Bash" }],
      }),
    ).toEqual({ action: "skip", format: "post-tool-batch" });
  });

  it("scans a Codex apply_patch call", () => {
    expect(
      decideHookAction({
        hook_event_name: "PostToolUse",
        tool_name: "apply_patch",
      }),
    ).toEqual({ action: "scan", format: "post-tool-use" });
  });

  it("scans a Cursor Write call", () => {
    expect(
      decideHookAction({ hook_event_name: "postToolUse", tool_name: "Write" }),
    ).toEqual({ action: "scan", format: "cursor" });
  });

  it("marks an Antigravity edit pending until the invocation ends", () => {
    expect(
      decideHookAction({
        hookEventName: "PostToolUse",
        conversationId: "abc",
        toolCall: { name: "write_file" },
      }),
    ).toEqual({ action: "mark-pending", format: "antigravity", key: "abc" });
    expect(
      decideHookAction({
        hookEventName: "PostInvocation",
        conversationId: "abc",
      }),
    ).toEqual({ action: "scan-if-pending", format: "antigravity", key: "abc" });
  });

  it("skips an Antigravity tool call that is not a file edit", () => {
    expect(
      decideHookAction({
        hookEventName: "PostToolUse",
        conversationId: "abc",
        toolCall: { name: "run_command" },
      }),
    ).toEqual({ action: "skip", format: "antigravity", key: "abc" });
  });
});

describe("formatHookOutput", () => {
  it("returns additionalContext for a PostToolBatch hook", () => {
    expect(
      _parseOutput({ format: "post-tool-batch", message: "fix it" }),
    ).toEqual({
      hookSpecificOutput: {
        hookEventName: "PostToolBatch",
        additionalContext: "fix it",
      },
    });
  });

  it("returns additionalContext for a Codex PostToolUse hook", () => {
    expect(
      _parseOutput({ format: "post-tool-use", message: "fix it" }),
    ).toEqual({
      hookSpecificOutput: {
        hookEventName: "PostToolUse",
        additionalContext: "fix it",
      },
    });
  });

  it("returns additional_context for Cursor", () => {
    expect(_parseOutput({ format: "cursor", message: "fix it" })).toEqual({
      additional_context: "fix it",
    });
  });

  it("injects a system message for Antigravity", () => {
    expect(_parseOutput({ format: "antigravity", message: "fix it" })).toEqual({
      injectSteps: [{ systemMessage: { systemMessage: "fix it" } }],
    });
  });

  it("prints empty JSON for Antigravity when there is nothing to report", () => {
    expect(formatHookOutput("antigravity", null)).toBe("{}");
    expect(formatHookOutput("cursor", null)).toBeNull();
  });
});
