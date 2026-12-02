import { describeReleaseFlagProblems } from "@ava-cli/ReleaseCli/releaseFlagUtils/releaseFlagUtils";
import { describe, expect, it } from "vitest";
import type { ReleaseFlagProblem } from "@ava-cli/ReleaseCli/releaseFlagUtils/releaseFlagUtils";

/** One problem of every kind, so a new kind must be added here to compile. */
const PROBLEM_OF_EACH_KIND: Record<
  ReleaseFlagProblem["kind"],
  ReleaseFlagProblem
> = {
  "unknown-flag": { kind: "unknown-flag", token: "--dryrun" },
  "inline-value": {
    kind: "inline-value",
    token: "--yes=false",
    flag: "--yes",
    value: "false",
    takesValue: false,
  },
  "stray-value": { kind: "stray-value", token: "dry-run" },
  "unicode-dash-flag": { kind: "unicode-dash-flag", token: "\u2013dry-run" },
};

describe("describeReleaseFlagProblems", () => {
  /** The refusal for `problems` when `--version` and `-v` take a value. */
  function _describe(problems: readonly ReleaseFlagProblem[]): string {
    return describeReleaseFlagProblems({
      problems,
      valueFlags: ["--version", "-v"],
    });
  }

  it("names a single unknown option", () => {
    expect(_describe([{ kind: "unknown-flag", token: "--dryrun" }])).toBe(
      "Unknown option: --dryrun.",
    );
  });

  it("names several unknown options in the plural", () => {
    expect(
      _describe([
        { kind: "unknown-flag", token: "--dryrun" },
        { kind: "unknown-flag", token: "--alpha" },
      ]),
    ).toBe("Unknown options: --dryrun, --alpha.");
  });

  it("calls an unknown --option=value token an unknown option", () => {
    expect(_describe([{ kind: "unknown-flag", token: "--nope=1" }])).toBe(
      "Unknown option: --nope=1.",
    );
  });

  it("tells the user a switch given true takes no value", () => {
    expect(
      _describe([
        {
          kind: "inline-value",
          token: "--dry-run=true",
          flag: "--dry-run",
          value: "true",
          takesValue: false,
        },
      ]),
    ).toBe(
      "`--dry-run=true`: `--dry-run` takes no value. Pass it to turn it " +
        "on, or leave it out.",
    );
  });

  it("tells the user to leave out a switch given false, not to pass it", () => {
    expect(
      _describe([
        {
          kind: "inline-value",
          token: "--yes=false",
          flag: "--yes",
          value: "false",
          takesValue: false,
        },
      ]),
    ).toBe(
      "`--yes=false`: `--yes` takes no value. Pass it to turn it on, or " +
        "leave it out.",
    );
  });

  it("tells the user to write a value-taking option and its value as two words", () => {
    expect(
      _describe([
        {
          kind: "inline-value",
          token: "--version=1.0.0",
          flag: "--version",
          value: "1.0.0",
          takesValue: true,
        },
      ]),
    ).toBe("Write `--version 1.0.0`, not `--version=1.0.0`.");
  });

  it("names a stray word and the command's options that take a value", () => {
    expect(_describe([{ kind: "stray-value", token: "dry-run" }])).toBe(
      "Unexpected word: dry-run. An option starts with `--`, and only " +
        "these options take a value: `--version`, `-v`.",
    );
  });

  it("names a stray word in a command with no option that takes a value", () => {
    expect(
      describeReleaseFlagProblems({
        problems: [{ kind: "stray-value", token: "dry-run" }],
        valueFlags: [],
      }),
    ).toBe(
      "Unexpected word: dry-run. An option starts with `--`, and no " +
        "option here takes a value.",
    );
  });

  it("tells the user to retype a long-dash option with plain hyphens", () => {
    const token = "\u2013dry-run";

    expect(_describe([{ kind: "unicode-dash-flag", token }])).toBe(
      `Retype the dashes as plain hyphens (-): ${token}.`,
    );
  });

  it.each(Object.values(PROBLEM_OF_EACH_KIND))(
    "never describes a $kind problem with an empty message",
    (problem) => {
      expect(_describe([problem])).not.toBe("");
    },
  );

  it("reports each kind of problem in its own sentence", () => {
    expect(
      _describe([
        { kind: "unknown-flag", token: "--dryrun" },
        {
          kind: "inline-value",
          token: "--version=1.0.0",
          flag: "--version",
          value: "1.0.0",
          takesValue: true,
        },
        { kind: "stray-value", token: "yes" },
      ]),
    ).toBe(
      [
        "Unknown option: --dryrun.",
        "Unexpected word: yes. An option starts with `--`, and only these",
        "options take a value: `--version`, `-v`.",
        "Write `--version 1.0.0`, not `--version=1.0.0`.",
      ].join(" "),
    );
  });
});
