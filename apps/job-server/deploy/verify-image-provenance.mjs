#!/usr/bin/env node
/**
 * Read-only verifier for `fly image show --json` output piped on stdin.
 * Validates canonical Fly registry, repository, MachineID, commit revision,
 * and immutable sha256 digest, printing
 * `<MachineID> <rev> registry.fly.io/<app>@<Digest>` for each entry.
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";

const COMMIT_SHA_PATTERN = /^[0-9a-f]{40}$/;
const DIGEST_PATTERN = /^sha256:[0-9a-f]{64}$/;

function _parseOptions(argv) {
  const { values } = parseArgs({
    args: argv,
    strict: true,
    allowPositionals: false,
    options: {
      "expected-commit": { type: "string" },
      app: { type: "string" },
      machine: { type: "string" },
      "expected-digest": { type: "string" },
    },
  });
  const expectedCommit = values["expected-commit"] ?? "";
  if (!COMMIT_SHA_PATTERN.test(expectedCommit)) {
    throw new Error(
      `--expected-commit must be a clean 40-hex SHA, got: "${expectedCommit}".`,
    );
  }
  const app = (values.app ?? "").trim();
  if (app.length === 0 || /\s/.test(app)) {
    throw new Error("--app must be a non-empty Fly app name.");
  }
  const machine = values.machine;
  if (machine !== undefined && machine.trim().length === 0) {
    throw new Error("--machine must be non-empty when provided.");
  }
  const expectedDigest = values["expected-digest"];
  if (expectedDigest !== undefined && !DIGEST_PATTERN.test(expectedDigest)) {
    throw new Error(
      `--expected-digest must match sha256:<64-hex>, got: "${expectedDigest}".`,
    );
  }
  return { expectedCommit, app, machine, expectedDigest };
}

function _parseStdinJson(raw) {
  if (raw.trim().length === 0) {
    throw new Error("No JSON output received from fly image show.");
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Invalid JSON from fly image show: ${detail}`);
  }
  if (parsed === null || typeof parsed !== "object") {
    throw new Error("Expected JSON object or array from fly image show.");
  }
  return parsed;
}

function _selectEntries({ parsed, machine }) {
  if (Array.isArray(parsed)) {
    if (parsed.length === 0) {
      throw new Error("No machine image entries returned.");
    }
    if (machine === undefined) {
      return parsed;
    }
    const matching = parsed.filter((entry) => {
      return (
        entry !== null &&
        typeof entry === "object" &&
        entry.MachineID === machine
      );
    });
    if (matching.length === 0) {
      throw new Error(`No image entry matched MachineID "${machine}".`);
    }
    return matching;
  }
  if (machine !== undefined && parsed.MachineID !== machine) {
    throw new Error(
      `MachineID mismatch: got "${String(parsed.MachineID ?? "")}", expected "${machine}".`,
    );
  }
  return [parsed];
}

function _parseLabels(rawLabels) {
  if (typeof rawLabels === "string") {
    let parsed;
    try {
      parsed = JSON.parse(rawLabels || "{}");
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(`Invalid Labels JSON: ${detail}`);
    }
    if (
      parsed === null ||
      typeof parsed !== "object" ||
      Array.isArray(parsed)
    ) {
      throw new Error("Parsed Labels value must be a JSON object.");
    }
    return parsed;
  }
  if (
    rawLabels !== null &&
    typeof rawLabels === "object" &&
    !Array.isArray(rawLabels)
  ) {
    return rawLabels;
  }
  throw new Error("Image entry is missing a valid Labels object.");
}

function _validateIdentity({ entry, config }) {
  if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
    throw new Error("Image entry must be a JSON object.");
  }
  const machineId =
    typeof entry.MachineID === "string" ? entry.MachineID.trim() : "";
  if (machineId.length === 0 || entry.MachineID !== machineId) {
    throw new Error("Image entry is missing a valid non-blank MachineID.");
  }
  if (config.machine !== undefined && machineId !== config.machine) {
    throw new Error(
      `MachineID mismatch: got "${machineId}", expected "${config.machine}".`,
    );
  }
  if (entry.Registry !== "registry.fly.io") {
    throw new Error(
      `Expected Registry "registry.fly.io", got: "${String(entry.Registry ?? "")}".`,
    );
  }
  if (entry.Repository !== config.app) {
    throw new Error(
      `Expected Repository "${config.app}", got: "${String(entry.Repository ?? "")}".`,
    );
  }
  return machineId;
}

function _formatVerifiedEntry({ entry, config }) {
  const machineId = _validateIdentity({ entry, config });
  const digest = typeof entry.Digest === "string" ? entry.Digest : "";
  if (!DIGEST_PATTERN.test(digest)) {
    throw new Error(
      `Expected immutable sha256:<64-hex> Digest, got: "${digest}".`,
    );
  }
  if (config.expectedDigest !== undefined && digest !== config.expectedDigest) {
    throw new Error(
      `Digest mismatch: got "${digest}", expected "${config.expectedDigest}".`,
    );
  }
  const labels = _parseLabels(entry.Labels);
  const rev =
    typeof labels["org.opencontainers.image.revision"] === "string"
      ? labels["org.opencontainers.image.revision"]
      : "";
  if (!COMMIT_SHA_PATTERN.test(rev)) {
    throw new Error(`Expected clean 40-hex image revision, got: "${rev}".`);
  }
  if (rev !== config.expectedCommit) {
    throw new Error(
      `Revision mismatch: got "${rev}", expected "${config.expectedCommit}".`,
    );
  }
  return `${machineId} ${rev} registry.fly.io/${config.app}@${digest}`;
}

function _main() {
  const config = _parseOptions(process.argv.slice(2));
  const parsed = _parseStdinJson(readFileSync(0, "utf8"));
  const entries = _selectEntries({ parsed, machine: config.machine });
  const lines = entries.map((entry) => {
    return _formatVerifiedEntry({ entry, config });
  });
  lines.forEach((line) => {
    console.log(line);
  });
}

try {
  _main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
