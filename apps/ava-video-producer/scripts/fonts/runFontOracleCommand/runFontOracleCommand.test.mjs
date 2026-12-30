import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { LicenseFixtures } from "../../../tests/LicenseFixtures.ts";
import { prepareCommandInvocation } from "../../runProducerCommand/prepareCommandInvocation.mjs";

const PACKAGE_ENTRY = "scripts/runProducerCommand/runProducerCommand.mjs";
const DIRECT_ENTRY = path.resolve(
  "scripts/fonts/runFontOracleCommand/runFontOracleCommand.ts",
);

test("oracle package help precedes unknown arguments and missing license", () => {
  for (const help of ["--help", "-h"]) {
    const result = spawnSync(
      process.execPath,
      [PACKAGE_ENTRY, "fonts:oracle", "--unknown", help],
      {
        env: LicenseFixtures.licenseTestEnvironment("/dev/null"),
        encoding: "utf8",
      },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Usage: pnpm fonts:oracle/);
    assert.match(result.stdout, /--test-name-pattern/);
    assert.match(result.stdout, /macOS arm64/);
    assert.equal(result.stderr, "");
  }
});

test("oracle package work requires a license before browser checks", () => {
  const result = spawnSync(process.execPath, [PACKAGE_ENTRY, "fonts:oracle"], {
    env: LicenseFixtures.licenseTestEnvironment("/dev/null"),
    encoding: "utf8",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Remotion license keys are required/);
  assert.doesNotMatch(result.stderr, /ENOENT|reference browser is missing/);
});

test("oracle command forwards a literal test selection without changing serial execution", async () => {
  const result = await prepareCommandInvocation({
    commandName: "fonts:oracle",
    arguments: ["--test-name-pattern=rejects a wrong|rejects substituted"],
    interactive: false,
  });
  assert.deepEqual(result.arguments, [
    "--test-name-pattern",
    "rejects a wrong|rejects substituted",
  ]);
  await assert.rejects(
    prepareCommandInvocation({
      commandName: "fonts:oracle",
      arguments: ["--test-concurrency=2"],
      interactive: false,
    }),
    /Unknown option/,
  );
});

test("direct oracle help succeeds outside the checkout without license or browser reads", () => {
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      import.meta.resolve("tsx"),
      DIRECT_ENTRY,
      "--unknown",
      "--help",
    ],
    {
      cwd: os.tmpdir(),
      env: LicenseFixtures.licenseTestEnvironment("/dev/null"),
      encoding: "utf8",
    },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Usage: pnpm fonts:oracle/);
  assert.equal(result.stderr, "");
});

test("direct oracle work fails with provisioning guidance when its reference browser is absent", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "font-oracle-command-"));
  try {
    const license = path.join(root, "license.env");
    await fs.writeFile(license, LicenseFixtures.makeFixtureFromDirectory());
    const result = spawnSync(
      process.execPath,
      ["--import", import.meta.resolve("tsx"), DIRECT_ENTRY],
      {
        cwd: root,
        env: LicenseFixtures.licenseTestEnvironment(license),
        encoding: "utf8",
      },
    );
    assert.equal(result.status, 1);
    assert.match(
      result.stderr,
      /reference browser is missing|requires macOS arm64/,
    );
    assert.match(result.stderr, /font-assets.md/);
    assert.match(result.stderr, / {2}⚠️/);
    assert.doesNotMatch(
      result.stderr,
      /ENOENT|rm_sec_|producerUnrelatedSecretFixture/,
    );
    assert.equal(result.stdout, "");
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
