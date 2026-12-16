/** Temporary-git-repo tests for `ShouldSkipCi.evaluateGitRange`. */
import { unlinkSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ShouldSkipCi } from "../ShouldSkipCi";
import { ShouldSkipCiFixtures } from "./ShouldSkipCiFixtures";

afterEach(ShouldSkipCiFixtures.cleanupTempDirs);

describe("ShouldSkipCi.evaluateGitRange", () => {
  it("skips a single-commit push tagged [skip deploy]", () => {
    const repoDir = ShouldSkipCiFixtures.createTempRepo();
    const beforeSha = ShouldSkipCiFixtures.git(repoDir, ["rev-parse", "HEAD"]);
    ShouldSkipCiFixtures.writeFile(
      repoDir,
      "package.json",
      '{"version":"0.15.1-dev"}\n',
    );
    const afterSha = ShouldSkipCiFixtures.commitAll(
      repoDir,
      "Bump version to 0.15.1-dev [skip deploy]",
    );

    const decision = ShouldSkipCi.evaluateGitRange({
      eventName: "push",
      beforeSha,
      afterSha,
      repoDir,
    });

    expect(decision.shouldSkip).toBe(true);
  });

  it("skips a multi-commit push combining [skip deploy] and safe files", () => {
    const repoDir = ShouldSkipCiFixtures.createTempRepo();
    const beforeSha = ShouldSkipCiFixtures.git(repoDir, ["rev-parse", "HEAD"]);

    ShouldSkipCiFixtures.writeFile(
      repoDir,
      "package.json",
      '{"version":"0.15.1-dev"}\n',
    );
    ShouldSkipCiFixtures.commitAll(
      repoDir,
      "Bump version to 0.15.1-dev [skip deploy]",
    );

    ShouldSkipCiFixtures.writeFile(repoDir, "docs/guide.md", "# Guide\n");
    ShouldSkipCiFixtures.writeFile(repoDir, "AGENTS.md", "# Agents\n");
    ShouldSkipCiFixtures.writeSymlink(repoDir, "CLAUDE.md", "AGENTS.md");
    ShouldSkipCiFixtures.writeSymlink(
      repoDir,
      ".agents/skills/my-skill",
      "../../agent-skills/public-skills/skills/my-skill",
    );
    const afterSha = ShouldSkipCiFixtures.commitAll(
      repoDir,
      "docs: add guide and skill symlink",
    );

    const decision = ShouldSkipCi.evaluateGitRange({
      eventName: "push",
      beforeSha,
      afterSha,
      repoDir,
    });

    expect(decision.shouldSkip).toBe(true);
  });

  it("runs CI when a multi-commit push includes a code commit", () => {
    const repoDir = ShouldSkipCiFixtures.createTempRepo();
    const beforeSha = ShouldSkipCiFixtures.git(repoDir, ["rev-parse", "HEAD"]);

    ShouldSkipCiFixtures.writeFile(
      repoDir,
      "package.json",
      '{"version":"0.15.1-dev"}\n',
    );
    ShouldSkipCiFixtures.commitAll(
      repoDir,
      "Bump version to 0.15.1-dev [skip deploy]",
    );

    ShouldSkipCiFixtures.writeFile(
      repoDir,
      "src/app.ts",
      "export const app = 1;\n",
    );
    const afterSha = ShouldSkipCiFixtures.commitAll(
      repoDir,
      "feat: add app constant",
    );

    const decision = ShouldSkipCi.evaluateGitRange({
      eventName: "push",
      beforeSha,
      afterSha,
      repoDir,
    });

    expect(decision.shouldSkip).toBe(false);
  });

  it("ignores [skip deploy] inside a squash-merge commit body", () => {
    const repoDir = ShouldSkipCiFixtures.createTempRepo();
    const beforeSha = ShouldSkipCiFixtures.git(repoDir, ["rev-parse", "HEAD"]);
    ShouldSkipCiFixtures.writeFile(
      repoDir,
      "src/login.ts",
      "export const login = true;\n",
    );
    const afterSha = ShouldSkipCiFixtures.commitAll(
      repoDir,
      "feat: ship login (#400)\n\n* wip: notes [skip deploy]",
    );

    const decision = ShouldSkipCi.evaluateGitRange({
      eventName: "push",
      beforeSha,
      afterSha,
      repoDir,
    });

    expect(decision.shouldSkip).toBe(false);
  });

  it("runs CI when a skill symlink is replaced with a regular file", () => {
    const repoDir = ShouldSkipCiFixtures.createTempRepo();
    ShouldSkipCiFixtures.writeSymlink(
      repoDir,
      ".agents/skills/my-skill",
      "../../agent-skills/public-skills/skills/my-skill",
    );
    const beforeSha = ShouldSkipCiFixtures.commitAll(
      repoDir,
      "docs: link skill",
    );

    unlinkSync(join(repoDir, ".agents/skills/my-skill"));
    ShouldSkipCiFixtures.writeFile(
      repoDir,
      ".agents/skills/my-skill",
      "console.log('hi');\n",
    );
    const afterSha = ShouldSkipCiFixtures.commitAll(
      repoDir,
      "chore: replace symlink with file",
    );

    const decision = ShouldSkipCi.evaluateGitRange({
      eventName: "push",
      beforeSha,
      afterSha,
      repoDir,
    });

    expect(decision.shouldSkip).toBe(false);
  });

  it("skips a push with spaces in safe markdown paths", () => {
    const repoDir = ShouldSkipCiFixtures.createTempRepo();
    const beforeSha = ShouldSkipCiFixtures.git(repoDir, ["rev-parse", "HEAD"]);
    ShouldSkipCiFixtures.writeFile(
      repoDir,
      "docs/release notes/v1 guide.md",
      "# Release\n",
    );
    const afterSha = ShouldSkipCiFixtures.commitAll(
      repoDir,
      "docs: add release notes",
    );

    const decision = ShouldSkipCi.evaluateGitRange({
      eventName: "push",
      beforeSha,
      afterSha,
      repoDir,
    });

    expect(decision.shouldSkip).toBe(true);
  });

  it("runs CI for a release merge commit changing package.json", () => {
    const repoDir = ShouldSkipCiFixtures.createTempRepo();
    const mainBeforeSha = ShouldSkipCiFixtures.git(repoDir, [
      "rev-parse",
      "HEAD",
    ]);

    ShouldSkipCiFixtures.git(repoDir, ["checkout", "-b", "release-branch"]);
    ShouldSkipCiFixtures.writeFile(
      repoDir,
      "package.json",
      '{"version":"0.15.0-rc1"}\n',
    );
    ShouldSkipCiFixtures.commitAll(repoDir, "Release: v0.15.0 [skip deploy]");

    ShouldSkipCiFixtures.git(repoDir, ["checkout", "develop"]);
    ShouldSkipCiFixtures.git(repoDir, [
      "merge",
      "--no-ff",
      "release-branch",
      "-m",
      "Release 0.15.0",
    ]);
    const afterSha = ShouldSkipCiFixtures.git(repoDir, ["rev-parse", "HEAD"]);

    const decision = ShouldSkipCi.evaluateGitRange({
      eventName: "push",
      beforeSha: mainBeforeSha,
      afterSha,
      repoDir,
    });

    expect(decision.shouldSkip).toBe(false);
  });

  it("skips a merge commit when all range commits only touch safe docs", () => {
    const repoDir = ShouldSkipCiFixtures.createTempRepo();
    const beforeSha = ShouldSkipCiFixtures.git(repoDir, ["rev-parse", "HEAD"]);

    ShouldSkipCiFixtures.git(repoDir, ["checkout", "-b", "docs-branch"]);
    ShouldSkipCiFixtures.writeFile(repoDir, "docs/guide.md", "# Guide\n");
    ShouldSkipCiFixtures.commitAll(repoDir, "docs: add guide");

    ShouldSkipCiFixtures.git(repoDir, ["checkout", "develop"]);
    ShouldSkipCiFixtures.git(repoDir, [
      "merge",
      "--no-ff",
      "docs-branch",
      "-m",
      "Merge branch 'docs-branch'",
    ]);
    const afterSha = ShouldSkipCiFixtures.git(repoDir, ["rev-parse", "HEAD"]);

    const decision = ShouldSkipCi.evaluateGitRange({
      eventName: "push",
      beforeSha,
      afterSha,
      repoDir,
    });

    expect(decision.shouldSkip).toBe(true);
  });
});
