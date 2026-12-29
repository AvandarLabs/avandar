/** Tests for the mock dotenv parser and the `format-dotenv-entry.mjs` CLI. */
import { spawnSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DeployScriptsTestFixtures } from "./DeployScriptsTestFixtures";
import { JobServerFlyRunbookTestFixtures } from "./JobServerFlyRunbookTestFixtures";

const LITERAL_SECRET = "prior #keep $WORD literal";
const EXPANSION_SENTINEL = "SHOULD_NOT_EXPAND";
const ENCODER_SCRIPT = join(
  DeployScriptsTestFixtures.DEPLOY_DIR,
  "format-dotenv-entry.mjs",
);

describe("job-server-fly-runbook.md dotenv literal encoding", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
    });
  });

  describe("upstream-faithful mock parser negative verification", () => {
    it("truncates unquoted comments in fly mode and expands/truncates/fails trailing backslash in godotenv mode", () => {
      const flyRes = spawnSync(
        process.execPath,
        [JobServerFlyRunbookTestFixtures.PARSE_DOTENV_FIXTURE, "fly"],
        {
          encoding: "utf8",
          input: `AVA_JOB_SERVER_SECRET=${LITERAL_SECRET}\n`,
          env: { ...process.env, WORD: EXPANSION_SENTINEL },
        },
      );
      expect(flyRes.status).toBe(0);
      expect(flyRes.stdout.trim()).toBe("AVA_JOB_SERVER_SECRET=prior");

      const dir = DeployScriptsTestFixtures.createTempDir(tempDirs);
      const commentFile = join(dir, "comment.env");
      writeFileSync(commentFile, "AVA_JOB_SERVER_SECRET=prior #keep\n");
      const gdComment = spawnSync(
        process.execPath,
        [
          JobServerFlyRunbookTestFixtures.PARSE_DOTENV_FIXTURE,
          "godotenv",
          commentFile,
        ],
        {
          encoding: "utf8",
          env: { ...process.env, WORD: EXPANSION_SENTINEL },
        },
      );
      expect(gdComment.status).toBe(0);
      expect(gdComment.stdout.trim()).toBe("AVA_JOB_SERVER_SECRET=prior");

      const expandFile = join(dir, "expand.env");
      writeFileSync(expandFile, "AVA_JOB_SERVER_SECRET=prior $WORD literal\n");
      const gdExpand = spawnSync(
        process.execPath,
        [
          JobServerFlyRunbookTestFixtures.PARSE_DOTENV_FIXTURE,
          "godotenv",
          expandFile,
        ],
        {
          encoding: "utf8",
          env: { ...process.env, WORD: EXPANSION_SENTINEL },
        },
      );
      expect(gdExpand.status).toBe(0);
      expect(gdExpand.stdout.trim()).toBe(
        `AVA_JOB_SERVER_SECRET=prior ${EXPANSION_SENTINEL} literal`,
      );

      const trailingFile = join(dir, "trailing.env");
      writeFileSync(trailingFile, "KEY='trailing\\'\n");
      const gdTrailing = spawnSync(
        process.execPath,
        [
          JobServerFlyRunbookTestFixtures.PARSE_DOTENV_FIXTURE,
          "godotenv",
          trailingFile,
        ],
        {
          encoding: "utf8",
        },
      );
      expect(gdTrailing.status).toBeGreaterThan(0);
    });
  });

  describe("format-dotenv-entry.mjs direct CLI behavior", () => {
    it("encodes valid values containing comments, vars, quotes, and mid-string backslashes literally", () => {
      const value = 'prior #keep $WORD "double" \\mid';
      const result = spawnSync(
        process.execPath,
        [ENCODER_SCRIPT, "--key", "AVA_JOB_SERVER_SECRET"],
        {
          encoding: "utf8",
          input: value,
        },
      );

      expect(result.status).toBe(0);
      expect(result.stdout).toBe(`AVA_JOB_SERVER_SECRET='${value}'\n`);
    });

    it("preserves a leading UTF-8 BOM verbatim as raw stdout bytes", () => {
      const bomBytes = Buffer.from([0xef, 0xbb, 0xbf]);
      const input = Buffer.concat([bomBytes, Buffer.from(LITERAL_SECRET)]);
      const expectedBuf = Buffer.concat([
        Buffer.from("AVA_JOB_SERVER_SECRET='"),
        bomBytes,
        Buffer.from(`${LITERAL_SECRET}'\n`),
      ]);
      const result = spawnSync(
        process.execPath,
        [ENCODER_SCRIPT, "--key", "AVA_JOB_SERVER_SECRET"],
        { input },
      );

      expect(result.status).toBe(0);
      expect(Buffer.compare(result.stdout, expectedBuf)).toBe(0);
    });

    it("exits non-zero on a bare UTF-8 BOM without echoing bytes", () => {
      const result = spawnSync(
        process.execPath,
        [ENCODER_SCRIPT, "--key", "AVA_JOB_SERVER_SECRET"],
        {
          encoding: "utf8",
          input: Buffer.from([0xef, 0xbb, 0xbf]),
        },
      );

      expect(result.status).toBeGreaterThan(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("non-empty");
      expect(result.stderr).not.toContain("\ufeff");
    });

    it.each([
      { label: "empty value", key: "AVA_JOB_SERVER_SECRET", value: "" },
      {
        label: "whitespace-only value",
        key: "AVA_JOB_SERVER_SECRET",
        value: "  \t ",
      },
      {
        label: "LF newline",
        key: "AVA_JOB_SERVER_SECRET",
        value: "secret\nline2",
      },
      {
        label: "CR newline",
        key: "AVA_JOB_SERVER_SECRET",
        value: "secret\rline2",
      },
      {
        label: "CRLF newline",
        key: "AVA_JOB_SERVER_SECRET",
        value: "secret\r\nline2",
      },
      {
        label: "single quote",
        key: "AVA_JOB_SERVER_SECRET",
        value: "bad'quote",
      },
      {
        label: "trailing backslash",
        key: "AVA_JOB_SERVER_SECRET",
        value: "trailing\\",
      },
      {
        label: "NUL byte",
        key: "AVA_JOB_SERVER_SECRET",
        value: "bad\0byte",
      },
      {
        label: "invalid lowercase key",
        key: "bad_key",
        value: "valid-secret-99",
      },
    ])(
      "exits non-zero for $label without echoing secret bytes",
      ({ key, value }) => {
        const result = spawnSync(
          process.execPath,
          [ENCODER_SCRIPT, "--key", key],
          {
            encoding: "utf8",
            input: value,
          },
        );

        expect(result.status).toBeGreaterThan(0);
        expect(result.stdout).toBe("");
        expect(result.stderr).toMatch(/Value for|--key/);
        if (value.trim().length > 0) {
          expect(result.stderr).not.toContain(value);
        }
      },
    );

    it("exits non-zero on invalid UTF-8 bytes without echoing input", () => {
      const result = spawnSync(
        process.execPath,
        [ENCODER_SCRIPT, "--key", "AVA_JOB_SERVER_SECRET"],
        {
          encoding: "utf8",
          input: Buffer.from([0xff, 0xfe]),
        },
      );

      expect(result.status).toBeGreaterThan(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("valid UTF-8");
      expect(result.stderr).not.toContain("\ufffd");
    });
  });
});
