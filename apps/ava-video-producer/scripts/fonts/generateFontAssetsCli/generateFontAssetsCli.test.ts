import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { LicenseFixtures } from "../../../tests/LicenseFixtures";

test("font CLI help bypasses missing license and inputs in every argv position", () => {
  const entry = "scripts/fonts/generateFontAssetsCli/generateFontAssetsCli.ts";
  [
    ["--help"],
    ["generate", "--unknown", "-h"],
    ["verify", "--help", "--unknown"],
  ].forEach((arguments_) => {
    const result = spawnSync(
      process.execPath,
      ["--import", "tsx", entry, ...arguments_],
      {
        env: LicenseFixtures.licenseTestEnvironment("/dev/null"),
        encoding: "utf8",
      },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Usage:/);
    assert.equal(result.stderr, "");
  });
});

test("font CLI work rejects missing license before reading font inputs", () => {
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "scripts/fonts/generateFontAssetsCli/generateFontAssetsCli.ts",
      "generate",
      "--source-dir",
      "/missing-font-inputs",
    ],
    {
      env: LicenseFixtures.licenseTestEnvironment("/dev/null"),
      encoding: "utf8",
    },
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Remotion license keys are required/);
  assert.doesNotMatch(result.stderr, /ENOENT/);
});
