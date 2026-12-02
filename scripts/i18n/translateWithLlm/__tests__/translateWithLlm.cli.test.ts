import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LOCALES_DIR, PROJECT_ROOT, SOURCE_LOCALE } from "../config";
import { TranslationCli } from "../translateWithLlm";

describe("config paths", () => {
  // These paths are computed by walking up from this module's own directory,
  // so a move or rename silently points them at the wrong tree. Assert against
  // the real repo layout instead of recomputing the same path math here.
  it("resolves PROJECT_ROOT to the repo root", () => {
    expect(existsSync(path.join(PROJECT_ROOT, "lingui.config.ts"))).toBe(true);
  });

  it("resolves LOCALES_DIR to the source locale catalog", () => {
    expect(
      existsSync(path.join(LOCALES_DIR, SOURCE_LOCALE, "messages.po")),
    ).toBe(true);
  });
});

describe("parseArgs", () => {
  it("returns help=true for --help", () => {
    const result = TranslationCli.parseArgs(["--help"]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.options.help).toBe(true);
    }
  });

  it("returns help=true for -h", () => {
    const result = TranslationCli.parseArgs(["-h"]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.options.help).toBe(true);
    }
  });

  it("parses --all", () => {
    const result = TranslationCli.parseArgs(["--all"]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.options.all).toBe(true);
      expect(result.options.scopes).toEqual([]);
      expect(result.options.locales).toEqual([]);
    }
  });

  it("parses --scope with a space-separated value", () => {
    const result = TranslationCli.parseArgs([
      "--scope",
      "WorkspaceSettingsPage",
    ]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.options.scopes).toEqual(["WorkspaceSettingsPage"]);
    }
  });

  it("parses --scope=foo equals form", () => {
    const result = TranslationCli.parseArgs(["--scope=WorkspaceSettingsPage"]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.options.scopes).toEqual(["WorkspaceSettingsPage"]);
    }
  });

  it("parses multiline inline --scope= values", () => {
    const result = TranslationCli.parseArgs([
      "--scope=WorkspaceSettingsPage,\nsrc/views/Dashboard",
    ]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.options.scopes).toEqual([
        "WorkspaceSettingsPage",
        "src/views/Dashboard",
      ]);
    }
  });

  it("supports repeated --scope flags", () => {
    const result = TranslationCli.parseArgs([
      "--scope",
      "WorkspaceSettingsPage",
      "--scope",
      "src/views/Dashboard",
    ]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.options.scopes).toEqual([
        "WorkspaceSettingsPage",
        "src/views/Dashboard",
      ]);
    }
  });

  it("supports comma-separated scopes within a single flag", () => {
    const result = TranslationCli.parseArgs([
      "--scope",
      "WorkspaceSettingsPage, src/views/Dashboard ,,",
    ]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.options.scopes).toEqual([
        "WorkspaceSettingsPage",
        "src/views/Dashboard",
      ]);
    }
  });

  it("parses repeated --locale flags", () => {
    const result = TranslationCli.parseArgs([
      "--locale",
      "es",
      "--locale",
      "fr",
    ]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.options.locales).toEqual(["es", "fr"]);
    }
  });

  it("parses comma-separated --locale values", () => {
    const result = TranslationCli.parseArgs(["--locale", "es,fr,zh-Hans"]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.options.locales).toEqual(["es", "fr", "zh-Hans"]);
    }
  });

  it("parses --model and --dry-run together", () => {
    const result = TranslationCli.parseArgs([
      "--model",
      "gpt-4o",
      "--dry-run",
      "--all",
    ]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.options.model).toBe("gpt-4o");
      expect(result.options.dryRun).toBe(true);
      expect(result.options.all).toBe(true);
    }
  });

  it("rejects --scope with a missing value", () => {
    const result = TranslationCli.parseArgs(["--scope"]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/--scope/);
    }
  });

  it("rejects --scope followed by another flag (no value)", () => {
    const result = TranslationCli.parseArgs(["--scope", "--locale", "es"]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/--scope/);
    }
  });

  it("rejects --all combined with --scope", () => {
    const result = TranslationCli.parseArgs([
      "--all",
      "--scope",
      "WorkspaceSettingsPage",
    ]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/--all/);
    }
  });

  it("rejects --all combined with --locale", () => {
    const result = TranslationCli.parseArgs(["--all", "--locale", "es"]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/--all/);
    }
  });

  it("rejects unknown flags", () => {
    const result = TranslationCli.parseArgs(["--frobnicate"]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/Unknown argument/);
    }
  });
});

describe("buildHelpText", () => {
  it("documents every CLI flag", () => {
    const help = TranslationCli.buildHelpText();
    expect(help).toContain("--help");
    expect(help).toContain("--all");
    expect(help).toContain("--scope");
    expect(help).toContain("--locale");
    expect(help).toContain("--model");
    expect(help).toContain("--dry-run");
  });

  it("mentions OPENAI_API_KEY and dotenv source files", () => {
    const help = TranslationCli.buildHelpText();
    expect(help).toContain("OPENAI_API_KEY");
    expect(help).toContain(".env.development");
  });

  it("does not reference OpenRouter", () => {
    const help = TranslationCli.buildHelpText();
    expect(help.toLowerCase()).not.toContain("openrouter");
  });
});
