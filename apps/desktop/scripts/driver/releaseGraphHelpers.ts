/*
 * Cargo dependency graph and text-pattern auditors used by the desktop release
 * guard to reject driver crates, test markers, ACL leaks, and dev addresses.
 */

import { access, readFile } from "node:fs/promises";

/** Non-routable RFC 2606 stand-in env vars for local release verification. */
export const RELEASE_FRONTEND_STANDIN_ENV: Readonly<Record<string, string>> = {
  VITE_SUPABASE_API_URL: "https://supabase.standin.invalid",
  VITE_APP_URL: "https://app.standin.invalid/",
  VITE_SUPABASE_ANON_KEY: "standin-release-check-key",
  VITE_TURNSTILE_SITE_KEY: "",
  VITE_GOOGLE_PICKER_API_KEY: "",
  VITE_GOOGLE_PICKER_APP_ID: "",
  VITE_OFFLINE_CHAT_MOCK: "",
  VITE_AVA_DATA_AGENT: "",
  VITE_FEATURE_FLAGS: "",
  VITE_HIDE_DEV_TOOLS: "true",
};

/** Pattern matching test-only bundle identifiers rejected in releases. */
export const TEST_IDENTIFIER_PATTERN =
  /(?:^|[.-])(?:test|debug|dev|wdio|driver)(?:$|[.-])/i;

/** Driver strings scanned in compiled binaries even after symbol stripping. */
export const FORBIDDEN_BINARY_DRIVER_MARKERS: readonly string[] = [
  "tauri-plugin-wdio-webdriver",
  "tauri_plugin_wdio_webdriver",
  "tauri-plugin-wdio",
  "tauri_plugin_wdio",
  "wdio-webdriver:default",
  "wdio-webdriver",
  "wdio:default",
  "wdio:allow-",
  "/wdio/eval",
  "TAURI_WEBDRIVER_PORT",
  "WDIO_EMBEDDED_SERVER",
  "WDIO WebDriver plugin",
  "window.wdioTauri",
  "__wdio_mocks__",
  "__wdio_element_events",
  "__WDIO__",
  "[WDIO-Rust]",
  "[WDIO-FRONTEND]",
  "__wdio_original_core__",
  "__wdio_emit",
  "[WDIO Execute]",
  "[WDIO] Failed to set global logger",
  "avandar-driver:",
];

/** Loopback/dev server prefixes rejected when embedded in release binaries. */
export const FORBIDDEN_BINARY_DEV_ADDRESS_MARKERS: readonly string[] = [
  "http://127.0.0.1:",
  "https://127.0.0.1:",
  "ws://127.0.0.1:",
  "wss://127.0.0.1:",
  "http://localhost:",
  "https://localhost:",
  "ws://localhost:",
  "wss://localhost:",
  "http://0.0.0.0:",
  "https://0.0.0.0:",
  "http://[::1]:",
  "https://[::1]:",
];

const FORBIDDEN_CRATE_PATTERNS: readonly RegExp[] = [
  /tauri[-_]plugin[-_]wdio/i,
  /tauri[-_]driver/i,
  /\bwdio\b/i,
  /webdriver/i,
  /test[-_]?driver/i,
];

const FORBIDDEN_TEXT_DRIVER_PATTERNS: readonly RegExp[] = [
  /tauri[-_]plugin[-_]wdio/i,
  /wdio[-_]webdriver/i,
  /wdio:(?:default|allow-)/i,
  /\/wdio\/eval/i,
  /TAURI_WEBDRIVER_PORT/,
  /WDIO_EMBEDDED_SERVER/,
  /__WDIO__/,
  /wdioTauri/,
  /__wdio_mocks__/,
  /__wdio_element_events/,
  /avandar-driver:/,
];

const FORBIDDEN_DEV_ADDRESS_PATTERNS: readonly RegExp[] = [
  /"devUrl"\s*:\s*"[^"]+"/i,
  /\bdevUrl\b\s*[:=]\s*["'`][^"'`]+["'`]/i,
  /(?:https?|wss?):\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?(?:[/?#"'\s]|$)/i,
  /(?:https?|wss?):\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.local(?::\d+)?(?:[/?#"'\s]|$)/i,
  /(?<![a-z0-9.-])(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]):\d+/i,
];

const FORBIDDEN_ACL_HOST_PATTERNS: readonly RegExp[] = [
  /(?<!tauri\.|ipc\.|asset\.)\blocalhost\b/i,
  /\b127\.0\.0\.1\b/,
  /\b0\.0\.0\.0\b/,
  /\[?::1\]?/,
  /[a-z0-9-]+\.local\b/i,
];

// Upstream `@supabase/auth-js` ships an unreachable default option literal for
// `GOTRUE_URL` alongside `STORAGE_KEY`, and `@tanstack/router-core` falls back
// to `"http://localhost"` when `window.origin === "null"`, both preserved in
// bundled JS.
const ALLOWED_BUNDLED_SCRIPT_PATTERNS: readonly RegExp[] = [
  /url\s*:\s*["'`]http:\/\/localhost:9999["'`]\s*,\s*storageKey\s*:\s*["'`]supabase\.auth\.token["'`]/g,
  /=\s*["'`]http:\/\/localhost:9999["'`]\s*[,;]\s*(?:(?:const|let|var)\s+)?[A-Za-z_$][\w$]*\s*=\s*["'`]supabase\.auth\.token["'`]/g,
  /window\.origin\s*!==\s*["']null["']\s*\?\s*this\.origin\s*=\s*window\.origin\s*:\s*this\.origin\s*=\s*["']http:\/\/localhost["']/g,
];

function _stripAllowedBundledScriptLiterals(content: string): string {
  return ALLOWED_BUNDLED_SCRIPT_PATTERNS.reduce((sanitized, pattern) => {
    return sanitized.replace(pattern, "");
  }, content);
}

function _isForbiddenCrateName(crateName: string): boolean {
  return FORBIDDEN_CRATE_PATTERNS.some((pattern) => {
    return pattern.test(crateName);
  });
}

function _extractResolvedGraphNodes(
  resolveValue: unknown,
): { nodeIds: string[]; hasDependencies: boolean } | undefined {
  if (
    typeof resolveValue !== "object" ||
    resolveValue === null ||
    Array.isArray(resolveValue)
  ) {
    return undefined;
  }
  const nodes = (resolveValue as Record<string, unknown>).nodes;
  if (!Array.isArray(nodes) || nodes.length === 0) {
    return undefined;
  }
  const nodeIds = nodes.flatMap((node) => {
    if (typeof node !== "object" || node === null || Array.isArray(node)) {
      return [];
    }
    const nodeId = (node as Record<string, unknown>).id;
    return typeof nodeId === "string" && nodeId.length > 0 ? [nodeId] : [];
  });
  if (nodeIds.length === 0) {
    return undefined;
  }
  const hasEdge = nodes.some((node) => {
    if (typeof node !== "object" || node === null || Array.isArray(node)) {
      return false;
    }
    const record = node as Record<string, unknown>;
    const deps = Array.isArray(record.dependencies) ? record.dependencies : [];
    const richDeps = Array.isArray(record.deps) ? record.deps : [];
    return deps.length > 0 || richDeps.length > 0;
  });
  return { nodeIds, hasDependencies: nodes.length > 1 || hasEdge };
}

function _getWorkspacePackageIds(
  record: Readonly<Record<string, unknown>>,
): Set<string> {
  const ids = new Set<string>();
  if (Array.isArray(record.workspace_members)) {
    record.workspace_members.forEach((memberId) => {
      if (typeof memberId === "string" && memberId.length > 0) {
        ids.add(memberId);
      }
    });
  }
  const resolveObj = record.resolve;
  if (
    typeof resolveObj === "object" &&
    resolveObj !== null &&
    !Array.isArray(resolveObj)
  ) {
    const rootId = (resolveObj as Record<string, unknown>).root;
    if (typeof rootId === "string" && rootId.length > 0) {
      ids.add(rootId);
    }
  }
  return ids;
}

function _extractDependencyRefs(dependencies: unknown): string[] {
  if (!Array.isArray(dependencies)) {
    return [];
  }
  return dependencies.flatMap((dep) => {
    if (typeof dep !== "object" || dep === null || Array.isArray(dep)) {
      return [];
    }
    const depRec = dep as Record<string, unknown>;
    return [depRec.name, depRec.rename].filter((value): value is string => {
      return typeof value === "string" && value.length > 0;
    });
  });
}

function _extractPackageRefs(
  options: Readonly<{ entry: unknown; workspaceIds: ReadonlySet<string> }>,
): string[] {
  const { entry, workspaceIds } = options;
  if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
    return [];
  }
  const record = entry as Record<string, unknown>;
  const nameRefs =
    typeof record.name === "string" && record.name.length > 0
      ? [record.name]
      : [];
  const depRefs = _extractDependencyRefs(record.dependencies);
  const shouldAuditFeatures =
    workspaceIds.size === 0 ||
    (typeof record.id === "string" && workspaceIds.has(record.id));
  const featureRefs =
    shouldAuditFeatures &&
    typeof record.features === "object" &&
    record.features !== null &&
    !Array.isArray(record.features)
      ? Object.entries(record.features as Record<string, unknown>).flatMap(
          ([featureName, targets]) => {
            const targetStrings = Array.isArray(targets)
              ? targets.filter((target): target is string => {
                  return typeof target === "string" && target.length > 0;
                })
              : [];
            return [featureName, ...targetStrings];
          },
        )
      : [];
  return [...nameRefs, ...depRefs, ...featureRefs];
}

function _inspectCargoMetadataJson(rawJson: string): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return ["missing or malformed Cargo graph JSON evidence"];
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return ["missing Cargo graph object evidence"];
  }
  const record = parsed as Record<string, unknown>;
  const packages = record.packages;
  if (!Array.isArray(packages) || packages.length === 0) {
    return ["missing resolved packages in Cargo graph evidence"];
  }
  const packageNames = packages.flatMap((entry) => {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      return [];
    }
    const name = (entry as Record<string, unknown>).name;
    return typeof name === "string" && name.length > 0 ? [name] : [];
  });
  if (packageNames.length === 0) {
    return ["missing named packages in Cargo graph evidence"];
  }
  const resolvedGraph = _extractResolvedGraphNodes(record.resolve);
  if (resolvedGraph === undefined || !resolvedGraph.hasDependencies) {
    return ["missing resolved Cargo dependency graph evidence"];
  }
  const workspaceIds = _getWorkspacePackageIds(record);
  const declaredRefs = packages.flatMap((entry) => {
    return _extractPackageRefs({ entry, workspaceIds });
  });
  const allCrateRefs = [
    ...new Set([...declaredRefs, ...resolvedGraph.nodeIds]),
  ];
  return allCrateRefs
    .filter((crateRef) => {
      return _isForbiddenCrateName(crateRef);
    })
    .map((crateRef) => {
      return `forbidden test driver crate in Cargo graph: ${crateRef}`;
    });
}

function _inspectCargoTreeText(rawTree: string): string[] {
  const lines = rawTree
    .split(/\r?\n/)
    .map((line) => {
      return line.trim();
    })
    .filter((line) => {
      return line.length > 0;
    });
  const versionedLines = lines.filter((line) => {
    return /\bv\d+\.\d+\.\d+\b/.test(line);
  });
  if (lines.length < 2 || versionedLines.length < 2) {
    return ["missing resolved cargo tree dependency evidence"];
  }
  return lines
    .filter((line) => {
      return _isForbiddenCrateName(line);
    })
    .map((line) => {
      return `forbidden test driver crate in Cargo tree: ${line}`;
    });
}

async function _loadGraphEvidence(
  graphInput: string,
): Promise<{ content: string } | { violation: string }> {
  const trimmed = graphInput.trim();
  if (trimmed.length === 0) {
    return { violation: "missing Cargo graph evidence" };
  }
  const looksLikeInlineContent =
    trimmed.startsWith("{") || trimmed.includes("\n");
  if (looksLikeInlineContent) {
    return { content: trimmed };
  }
  try {
    await access(trimmed);
    const fileContent = (await readFile(trimmed, "utf8")).trim();
    if (fileContent.length === 0) {
      return { violation: `missing Cargo graph contents in ${trimmed}` };
    }
    return { content: fileContent };
  } catch {
    if (/\bv\d+\.\d+\.\d+\b/.test(trimmed)) {
      return { content: trimmed };
    }
    return { violation: `missing Cargo graph file: ${trimmed}` };
  }
}

/** Audits `cargo metadata` JSON or `cargo tree` text for driver crates. */
export async function inspectCargoGraph(graph: string): Promise<string[]> {
  const loaded = await _loadGraphEvidence(graph);
  if ("violation" in loaded) {
    return [loaded.violation];
  }
  if (loaded.content.startsWith("{")) {
    return _inspectCargoMetadataJson(loaded.content);
  }
  return _inspectCargoTreeText(loaded.content);
}

/** Scans text content for driver markers, ACL leaks, and dev addresses. */
export function inspectTextForForbiddenPatterns(
  options: Readonly<{
    label: string;
    content: string;
    isAclFile: boolean;
    isBundledScriptFile?: boolean;
  }>,
): string[] {
  const driverViolations = FORBIDDEN_TEXT_DRIVER_PATTERNS.filter((pattern) => {
    return pattern.test(options.content);
  }).map((pattern) => {
    return `forbidden test driver marker (${pattern.source}) in ${options.label}`;
  });
  const devAddressContent =
    options.isBundledScriptFile === true && !options.isAclFile
      ? _stripAllowedBundledScriptLiterals(options.content)
      : options.content;
  const devAddressViolations = FORBIDDEN_DEV_ADDRESS_PATTERNS.filter(
    (pattern) => {
      return pattern.test(devAddressContent);
    },
  ).map((pattern) => {
    return `forbidden development address (${pattern.source}) in ${options.label}`;
  });
  const aclViolations = options.isAclFile
    ? FORBIDDEN_ACL_HOST_PATTERNS.filter((pattern) => {
        return pattern.test(options.content);
      }).map((pattern) => {
        return `forbidden development address host in ACL ${options.label}: ${pattern.source}`;
      })
    : [];
  return [...driverViolations, ...devAddressViolations, ...aclViolations];
}
