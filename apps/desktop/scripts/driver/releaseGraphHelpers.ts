/*
 * Cargo dependency graph and text-pattern auditors used by the desktop release
 * guard to reject driver crates, test markers, ACL leaks, and dev addresses.
 */

import { access, readFile } from "node:fs/promises";
import {
  ALLOWED_BUNDLED_SCRIPT_PATTERNS,
  FORBIDDEN_ACL_HOST_PATTERNS,
  FORBIDDEN_CRATE_PATTERNS,
  FORBIDDEN_DEV_ADDRESS_PATTERNS,
  FORBIDDEN_TEXT_DRIVER_PATTERNS,
  RELEASE_FRONTEND_STANDIN_ENV,
  TEST_IDENTIFIER_PATTERN,
} from "./releaseGuard.constants";

export { RELEASE_FRONTEND_STANDIN_ENV, TEST_IDENTIFIER_PATTERN };

type NodeRecordEntry = {
  id: string;
  node: Record<string, unknown>;
};

function _isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function _isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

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

function _collectRootIds(
  record: Readonly<Record<string, unknown>>,
): { rootIds: Set<string>; violations: string[] } {
  const rootIds = new Set<string>();
  const violations: string[] = [];
  const resolveObj = _isPlainRecord(record.resolve)
    ? record.resolve
    : undefined;
  if (_isNonEmptyString(resolveObj?.root)) {
    rootIds.add(resolveObj.root);
  }
  if (Array.isArray(record.workspace_members)) {
    record.workspace_members.forEach((memberId) => {
      if (_isNonEmptyString(memberId)) {
        rootIds.add(memberId);
      } else {
        violations.push("invalid workspace_members entry in Cargo graph");
      }
    });
  }
  if (rootIds.size === 0) {
    violations.push(
      "missing resolve.root or workspace_members in Cargo graph evidence",
    );
  }
  return { rootIds, violations };
}

function _extractNodeEdgeTargets(
  node: Readonly<Record<string, unknown>>,
): { targets: string[]; invalid: boolean } {
  const targets: string[] = [];
  let invalid = false;
  if (node.dependencies !== undefined) {
    if (!Array.isArray(node.dependencies)) {
      invalid = true;
    } else {
      node.dependencies.forEach((dep) => {
        if (_isNonEmptyString(dep)) {
          targets.push(dep);
        } else {
          invalid = true;
        }
      });
    }
  }
  if (node.deps !== undefined) {
    if (!Array.isArray(node.deps)) {
      invalid = true;
    } else {
      node.deps.forEach((dep) => {
        if (_isPlainRecord(dep) && _isNonEmptyString(dep.pkg)) {
          targets.push(dep.pkg);
        } else {
          invalid = true;
        }
      });
    }
  }
  return { targets, invalid };
}

function _validateGraphEdges(
  options: Readonly<{
    nodeRecords: readonly NodeRecordEntry[];
    packageIdSet: ReadonlySet<string>;
    nodeIdSet: ReadonlySet<string>;
    rootIds: ReadonlySet<string>;
  }>,
): string[] {
  const violations: string[] = [];
  let hasRootEdge = false;
  options.nodeRecords.forEach(({ id, node }) => {
    const { targets, invalid } = _extractNodeEdgeTargets(node);
    if (invalid) {
      violations.push(`unresolved Cargo dependency edge on node: ${id}`);
    }
    targets.forEach((targetId) => {
      if (
        !options.packageIdSet.has(targetId) ||
        !options.nodeIdSet.has(targetId)
      ) {
        violations.push(
          `unresolved Cargo dependency target in graph: ${targetId}`,
        );
      }
    });
    if (options.rootIds.has(id) && targets.length > 0) {
      hasRootEdge = true;
    }
  });
  if (!hasRootEdge) {
    violations.push(
      "disconnected Cargo dependency graph: missing resolved root dependency edges",
    );
  }
  return violations;
}

function _collectValidatedNodes(
  options: Readonly<{
    nodes: readonly unknown[];
    packageIdSet: ReadonlySet<string>;
  }>,
): {
  nodeRecords: NodeRecordEntry[];
  nodeIdSet: Set<string>;
  violations: string[];
} {
  const nodeRecords: NodeRecordEntry[] = [];
  const nodeIdSet = new Set<string>();
  const violations: string[] = [];
  options.nodes.forEach((entry) => {
    if (!_isPlainRecord(entry) || !_isNonEmptyString(entry.id)) {
      violations.push("missing node id in resolved Cargo graph evidence");
      return;
    }
    if (!options.packageIdSet.has(entry.id)) {
      violations.push(
        `unresolved Cargo graph node not present in packages: ${entry.id}`,
      );
    }
    nodeIdSet.add(entry.id);
    nodeRecords.push({ id: entry.id, node: entry });
  });
  return { nodeRecords, nodeIdSet, violations };
}

function _validateResolvedGraph(
  options: Readonly<{
    record: Readonly<Record<string, unknown>>;
    packageIdSet: ReadonlySet<string>;
  }>,
): { nodeIds: string[]; rootIds: Set<string>; violations: string[] } {
  const { record, packageIdSet } = options;
  if (
    !_isPlainRecord(record.resolve) ||
    !Array.isArray(record.resolve.nodes) ||
    record.resolve.nodes.length === 0
  ) {
    return {
      nodeIds: [],
      rootIds: new Set(),
      violations: ["missing resolved Cargo dependency graph evidence"],
    };
  }
  const { rootIds, violations } = _collectRootIds(record);
  const {
    nodeRecords,
    nodeIdSet,
    violations: nodeViolations,
  } = _collectValidatedNodes({ nodes: record.resolve.nodes, packageIdSet });
  violations.push(...nodeViolations);
  rootIds.forEach((rootId) => {
    if (!packageIdSet.has(rootId) || !nodeIdSet.has(rootId)) {
      violations.push(
        `unresolved Cargo root or workspace member in graph: ${rootId}`,
      );
    }
  });
  violations.push(
    ..._validateGraphEdges({ nodeRecords, packageIdSet, nodeIdSet, rootIds }),
  );
  return { nodeIds: [...nodeIdSet], rootIds, violations };
}

function _extractPackageRefs(
  options: Readonly<{ entry: unknown; workspaceIds: ReadonlySet<string> }>,
): string[] {
  const { entry, workspaceIds } = options;
  if (!_isPlainRecord(entry)) {
    return [];
  }
  const nameRefs = _isNonEmptyString(entry.name) ? [entry.name] : [];
  const depRefs = Array.isArray(entry.dependencies)
    ? entry.dependencies.flatMap((dep) => {
        return _isPlainRecord(dep)
          ? [dep.name, dep.rename].filter(_isNonEmptyString)
          : [];
      })
    : [];
  const shouldAuditFeatures =
    workspaceIds.size === 0 ||
    (_isNonEmptyString(entry.id) && workspaceIds.has(entry.id));
  const featureRefs =
    shouldAuditFeatures && _isPlainRecord(entry.features)
      ? Object.entries(entry.features).flatMap(([featureName, targets]) => {
          const targetStrings = Array.isArray(targets)
            ? targets.filter(_isNonEmptyString)
            : [];
          return [featureName, ...targetStrings];
        })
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
  if (!_isPlainRecord(parsed)) {
    return ["missing Cargo graph object evidence"];
  }
  const packages = parsed.packages;
  if (!Array.isArray(packages) || packages.length === 0) {
    return ["missing resolved packages in Cargo graph evidence"];
  }
  const packageIdSet = new Set<string>();
  const invalidPackage = packages.some((entry) => {
    if (
      !_isPlainRecord(entry) ||
      !_isNonEmptyString(entry.id) ||
      !_isNonEmptyString(entry.name)
    ) {
      return true;
    }
    packageIdSet.add(entry.id);
    return false;
  });
  if (invalidPackage || packageIdSet.size === 0) {
    return ["missing package id or name in Cargo graph evidence"];
  }
  const resolved = _validateResolvedGraph({ record: parsed, packageIdSet });
  const declaredRefs = packages.flatMap((entry) => {
    return _extractPackageRefs({ entry, workspaceIds: resolved.rootIds });
  });
  const forbiddenViolations = [
    ...new Set([...declaredRefs, ...resolved.nodeIds]),
  ]
    .filter(_isForbiddenCrateName)
    .map((crateRef) => {
      return `forbidden test driver crate in Cargo graph: ${crateRef}`;
    });
  return [...resolved.violations, ...forbiddenViolations];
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
  return lines.filter(_isForbiddenCrateName).map((line) => {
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
  if (trimmed.startsWith("{") || trimmed.includes("\n")) {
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
