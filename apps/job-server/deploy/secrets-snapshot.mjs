#!/usr/bin/env node
/**
 * Identity-bound atomic secret inventory helper for Fly and Supabase runbook
 * snapshots. Reads structured JSON inventories from stdin on `save` and prints
 * `present:<key>` / `absent:<key>` lines on `classify` without secret values.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";

function _requireNonEmpty(options) {
  const value = (options.value ?? "").trim();
  if (value.length === 0) {
    throw new Error(`Missing required option ${options.flag}.`);
  }
  return value;
}

function _buildTarget(options) {
  if (options.kind === "fly") {
    if (options.projectRef !== undefined) {
      throw new Error("--project-ref is not valid for --kind fly.");
    }
    return {
      org: _requireNonEmpty({ value: options.org, flag: "--org" }),
      app: _requireNonEmpty({ value: options.app, flag: "--app" }),
    };
  }
  if (options.org !== undefined || options.app !== undefined) {
    throw new Error("--org and --app are not valid for --kind edge.");
  }
  return {
    projectRef: _requireNonEmpty({
      value: options.projectRef,
      flag: "--project-ref",
    }),
  };
}

function _parseKeys(rawKeys) {
  const keys = _requireNonEmpty({ value: rawKeys, flag: "--keys" })
    .split(",")
    .map((key) => {
      return key.trim();
    });
  if (keys.some((key) => key.length === 0)) {
    throw new Error("--keys must contain only non-empty secret names.");
  }
  return keys;
}

function _parseKindAndEnv(options) {
  if (options.kind !== "fly" && options.kind !== "edge") {
    throw new Error('--kind must be "fly" or "edge".');
  }
  if (
    options.environment !== "staging" &&
    options.environment !== "production"
  ) {
    throw new Error('--environment must be "staging" or "production".');
  }
  return { kind: options.kind, environment: options.environment };
}

function _parseCliArgs(argv) {
  const [command, ...rest] = argv;
  if (command !== "save" && command !== "classify") {
    throw new Error('Subcommand must be "save" or "classify".');
  }
  const { values } = parseArgs({
    args: rest,
    strict: true,
    allowPositionals: false,
    options: {
      file: { type: "string" },
      kind: { type: "string" },
      environment: { type: "string" },
      org: { type: "string" },
      app: { type: "string" },
      "project-ref": { type: "string" },
      keys: { type: "string" },
    },
  });
  const { kind, environment } = _parseKindAndEnv({
    kind: values.kind,
    environment: values.environment,
  });
  const file = _requireNonEmpty({ value: values.file, flag: "--file" });
  const target = _buildTarget({
    kind,
    org: values.org,
    app: values.app,
    projectRef: values["project-ref"],
  });
  if (command === "save" && values.keys !== undefined) {
    throw new Error("--keys is only valid for classify.");
  }
  const keys = command === "classify" ? _parseKeys(values.keys) : [];
  return { command, file, kind, environment, target, keys };
}

function _parseInventoryNames(rawStdin) {
  if (rawStdin.trim().length === 0) {
    throw new Error("Secrets inventory stdin is empty.");
  }
  let parsed;
  try {
    parsed = JSON.parse(rawStdin);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Invalid secrets inventory JSON: ${detail}`);
  }
  if (!Array.isArray(parsed)) {
    throw new Error("Secrets inventory JSON must be an array.");
  }
  const names = parsed.map((item) => {
    if (item === null || typeof item !== "object" || Array.isArray(item)) {
      throw new Error("Secrets inventory entry must be a JSON object.");
    }
    const rawName =
      typeof item.name === "string"
        ? item.name
        : typeof item.Name === "string"
          ? item.Name
          : "";
    const trimmed = rawName.trim();
    if (trimmed.length === 0) {
      throw new Error("Secrets inventory entry is missing a secret name.");
    }
    return trimmed;
  });
  return Array.from(new Set(names)).sort();
}

function _targetsMatch({ expected, actual, kind }) {
  if (actual === null || typeof actual !== "object" || Array.isArray(actual)) {
    return false;
  }
  const keys = Object.keys(actual);
  if (kind === "fly") {
    return (
      keys.length === 2 &&
      actual.org === expected.org &&
      actual.app === expected.app
    );
  }
  return keys.length === 1 && actual.projectRef === expected.projectRef;
}

function _hasValidSnapshotShape(parsed) {
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return false;
  }
  const validNames =
    Array.isArray(parsed.secretNames) &&
    parsed.secretNames.every((name) => {
      return typeof name === "string" && name.trim().length > 0;
    });
  return parsed.schemaVersion === 1 && validNames;
}

function _readValidatedSnapshot(config) {
  const raw = readFileSync(config.file, "utf8");
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Corrupt snapshot JSON in ${config.file}: ${detail}`);
  }
  if (!_hasValidSnapshotShape(parsed)) {
    throw new Error(`Snapshot ${config.file} failed schema validation.`);
  }
  const identityMatches =
    parsed.kind === config.kind &&
    parsed.environment === config.environment &&
    _targetsMatch({
      expected: config.target,
      actual: parsed.target,
      kind: config.kind,
    });
  if (!identityMatches) {
    throw new Error(
      `Snapshot ${config.file} target identity does not match requested target.`,
    );
  }
  return parsed;
}

function _handleSave(config) {
  const secretNames = _parseInventoryNames(readFileSync(0, "utf8"));
  const payload = {
    schemaVersion: 1,
    kind: config.kind,
    environment: config.environment,
    target: config.target,
    secretNames,
  };
  const parentDir = dirname(config.file);
  if (!existsSync(parentDir)) {
    mkdirSync(parentDir, { recursive: true, mode: 0o700 });
  }
  try {
    writeFileSync(config.file, `${JSON.stringify(payload, null, 2)}\n`, {
      flag: "wx",
      mode: 0o600,
    });
  } catch (error) {
    const isExists =
      error !== null && typeof error === "object" && error.code === "EEXIST";
    if (!isExists) {
      throw error;
    }
    _readValidatedSnapshot(config);
    console.error(
      `Keeping existing snapshot ${config.file} (not overwritten).`,
    );
  }
}

function _handleClassify(config) {
  const snapshot = _readValidatedSnapshot(config);
  const presentSet = new Set(snapshot.secretNames);
  config.keys.forEach((key) => {
    console.log(`${presentSet.has(key) ? "present" : "absent"}:${key}`);
  });
}

function _main() {
  const config = _parseCliArgs(process.argv.slice(2));
  if (config.command === "save") {
    _handleSave(config);
  } else {
    _handleClassify(config);
  }
}

try {
  _main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
