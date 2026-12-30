/*
 * Hardened `Info.plist` parser and `CFBundleExecutable` path-confinement
 * helpers shared by `buildDriver`, `releaseGuard`, and `releaseInspectHelpers`.
 */

import { readFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { TEST_IDENTIFIER_PATTERN } from "./releaseAudit.constants";
import { inspectTextForForbiddenPatterns } from "./releaseGraphHelpers";

/** Parsed bundle metadata extracted from a macOS `.app/Contents/Info.plist`. */
export type ParsedPlistMetadata = {
  bundleIdentifier: string;
  executableName: string;
};

type PlistKeyExtraction = {
  value: string | undefined;
  count: number;
};

function _stripXmlComments(xml: string): string {
  return xml.replace(/<!--[\s\S]*?-->/g, "");
}

function _extractUniquePlistStringValue(
  options: Readonly<{ plistXml: string; key: string }>,
): PlistKeyExtraction {
  const keyTagPattern = new RegExp(`<key>\\s*${options.key}\\s*</key>`, "g");
  const keyMatches = Array.from(options.plistXml.matchAll(keyTagPattern));
  if (keyMatches.length !== 1) {
    return { value: undefined, count: keyMatches.length };
  }
  const valuePattern = new RegExp(
    `<key>\\s*${options.key}\\s*</key>\\s*<string>([^<]*)</string>`,
  );
  const valueMatch = valuePattern.exec(options.plistXml);
  const trimmed = valueMatch?.[1]?.trim();
  return {
    value: trimmed !== undefined && trimmed.length > 0 ? trimmed : undefined,
    count: 1,
  };
}

/** Returns whether a `CFBundleExecutable` value is a safe direct filename. */
export function isSafeBundleExecutableName(executableName: string): boolean {
  if (
    executableName.length === 0 ||
    executableName === "." ||
    executableName === ".."
  ) {
    return false;
  }
  return (
    !executableName.includes("/") &&
    !executableName.includes("\\") &&
    !executableName.includes("\0")
  );
}

/** Returns a `CFBundleExecutable` confined directly inside `Contents/MacOS`. */
export function getConfinedBundleExecutablePath(
  options: Readonly<{
    bundlePath: string;
    executableName: string;
  }>,
): string {
  if (!isSafeBundleExecutableName(options.executableName)) {
    throw new Error(
      `Invalid CFBundleExecutable "${options.executableName}": path traversal or separator is forbidden`,
    );
  }
  const macOsDir = resolve(options.bundlePath, "Contents/MacOS");
  const candidatePath = resolve(macOsDir, options.executableName);
  if (
    dirname(candidatePath) !== macOsDir ||
    basename(candidatePath) !== options.executableName
  ) {
    throw new Error(
      `CFBundleExecutable "${options.executableName}" escapes ${macOsDir}`,
    );
  }
  return candidatePath;
}

function _checkSinglePlistField(
  options: Readonly<{
    extraction: PlistKeyExtraction;
    key: string;
    validateValue: (value: string) => string | undefined;
  }>,
): string | undefined {
  if (options.extraction.count > 1) {
    return `duplicate ${options.key} key in Info.plist`;
  }
  if (options.extraction.value === undefined) {
    return `missing ${options.key} in Info.plist`;
  }
  return options.validateValue(options.extraction.value);
}

function _collectPlistViolations(
  options: Readonly<{
    strippedXml: string;
    idExtraction: PlistKeyExtraction;
    execExtraction: PlistKeyExtraction;
  }>,
): string[] {
  const idViolation = _checkSinglePlistField({
    extraction: options.idExtraction,
    key: "CFBundleIdentifier",
    validateValue: (value) => {
      return TEST_IDENTIFIER_PATTERN.test(value)
        ? `forbidden test identifier in Info.plist: ${value}`
        : undefined;
    },
  });
  const execViolation = _checkSinglePlistField({
    extraction: options.execExtraction,
    key: "CFBundleExecutable",
    validateValue: (value) => {
      return isSafeBundleExecutableName(value)
        ? undefined
        : `unsafe CFBundleExecutable path in Info.plist: ${value}`;
    },
  });
  return [
    ...(idViolation !== undefined ? [idViolation] : []),
    ...(execViolation !== undefined ? [execViolation] : []),
    ...inspectTextForForbiddenPatterns({
      label: "Contents/Info.plist",
      content: options.strippedXml,
      isAclFile: false,
    }),
  ];
}

function _validatePlistFields(plistXml: string): {
  metadata: ParsedPlistMetadata | undefined;
  violations: string[];
} {
  const strippedXml = _stripXmlComments(plistXml);
  const idExtraction = _extractUniquePlistStringValue({
    plistXml: strippedXml,
    key: "CFBundleIdentifier",
  });
  const execExtraction = _extractUniquePlistStringValue({
    plistXml: strippedXml,
    key: "CFBundleExecutable",
  });
  const violations = _collectPlistViolations({
    strippedXml,
    idExtraction,
    execExtraction,
  });
  const bundleIdentifier = idExtraction.value;
  const executableName = execExtraction.value;
  const hasValidMetadata =
    idExtraction.count === 1 &&
    execExtraction.count === 1 &&
    bundleIdentifier !== undefined &&
    executableName !== undefined &&
    isSafeBundleExecutableName(executableName);
  return {
    metadata: hasValidMetadata
      ? { bundleIdentifier, executableName }
      : undefined,
    violations,
  };
}

/** Parses `Info.plist`, rejecting spoofing, duplicates, and test IDs. */
export async function parseAndInspectInfoPlist(plistPath: string): Promise<{
  metadata: ParsedPlistMetadata | undefined;
  violations: string[];
}> {
  let plistXml: string;
  try {
    plistXml = await readFile(plistPath, "utf8");
  } catch {
    return {
      metadata: undefined,
      violations: [`missing Info.plist at ${plistPath}`],
    };
  }
  if (plistXml.trim().length === 0) {
    return {
      metadata: undefined,
      violations: [`empty Info.plist at ${plistPath}`],
    };
  }
  return _validatePlistFields(plistXml);
}

/** Reads a bundle's confined `Contents/MacOS/<executable>` path or throws. */
export async function readConfinedBundleExecutable(
  bundlePath: string,
): Promise<string> {
  const plistXml = await readFile(
    join(bundlePath, "Contents/Info.plist"),
    "utf8",
  );
  const strippedXml = _stripXmlComments(plistXml);
  const execExtraction = _extractUniquePlistStringValue({
    plistXml: strippedXml,
    key: "CFBundleExecutable",
  });
  if (execExtraction.count > 1) {
    throw new Error(
      `Staged bundle Info.plist has duplicate CFBundleExecutable in ${bundlePath}`,
    );
  }
  if (execExtraction.value === undefined) {
    throw new Error(
      `Staged bundle Info.plist is missing CFBundleExecutable in ${bundlePath}`,
    );
  }
  return getConfinedBundleExecutablePath({
    bundlePath,
    executableName: execExtraction.value,
  });
}
