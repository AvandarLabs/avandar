/* oxlint-disable import/extensions -- Node needs source extensions. */

import { getTestWitnessContextFromSource } from "./getTestWitnessContextFromSource.ts";
import type { SeedKind } from "./nativeSafeRules.types.ts";

function _getJsxWitnesses({
  path,
  markerIndex,
}: Readonly<{ path: string; markerIndex: number }>): Array<[string, string]> {
  if (!/\.[jt]sx$/.test(path)) {
    return [];
  }
  const marker = `avandarCoverage${markerIndex}`;
  return [
    [
      "jsx-render-helpers",
      `
function _${marker}Render() { return <i />; }
function AvandarCoverage${markerIndex}Owner() { return <>{_${marker}Render()}</>; }
`,
    ],
    ["jsx-display-text", `\nconst ${marker}Text = <span>Save</span>;\n`],
    [
      "jsx-display-props",
      `\nconst ${marker}Input = <input placeholder="Search" />;\n`,
    ],
    [
      "static-style-objects",
      `\nconst ${marker}Style = <div style={{color:"red"}} />;\n`,
    ],
    [
      "tailwind-class-tokens",
      `\nconst ${marker}Class = <div className="w-full" />;\n`,
    ],
  ];
}

function _getJavaScriptWitnesses(marker: string): Array<[string, string]> {
  return [
    [
      "multiline-effects",
      `
import { useEffect as use${marker}Effect } from "react";
use${marker}Effect(() => {
  console.log(1);
}, []);
`,
    ],
    [
      "notification-copy",
      `
import { notifySuccess as ${marker}Notify } from "@/utils/notifications/notify";
${marker}Notify("Saved");
`,
    ],
    [
      "translation-function-escape",
      `
import { t as ${marker}Translator } from "@lingui/core/macro";
function _${marker}Consume(value) { return value; }
_${marker}Consume(${marker}Translator);
`,
    ],
  ];
}

function _getModuleWitness({
  path,
  marker,
  markerIndex,
}: Readonly<{
  path: string;
  marker: string;
  markerIndex: number;
}>): [string, string] | undefined {
  if (!/\.tsx?$/.test(path) || path.endsWith(".d.ts")) {
    return undefined;
  }
  return [
    "stateless-module-builders",
    `
import { createModule as ${marker}Make } from "@avandar/modules";
const AvandarCoverage${markerIndex}Module = ${marker}Make("Coverage", {
  builder: () => ({ count: 1 }),
});
`,
  ];
}

function _getTestWitness({
  path,
  source,
  marker,
}: Readonly<{
  path: string;
  source: string;
  marker: string;
}>): [string, string] | undefined {
  if (!/\.(?:test|spec)\.(?:[jt]sx?|mjs)$/.test(path)) {
    return undefined;
  }
  const { hasNonVitestTests, vitestBinding } =
    getTestWitnessContextFromSource(source);
  if (hasNonVitestTests || !vitestBinding) {
    return undefined;
  }
  return [
    "closed-tautologies",
    `
import { expect as expect${marker} } from "vitest";
${vitestBinding}("coverage assertion", () => {
  expect${marker}(true).toBe(true);
});
`,
  ];
}

/**
 * Builds the independently ranged guided UI and Vitest witnesses for
 * createNativeSeedFromSource. Names derive from its collision-free marker.
 */
export function makeUiWitnessesFromSource({
  path,
  source,
  markerIndex,
  kind,
}: Readonly<{
  path: string;
  source: string;
  markerIndex: number;
  kind: SeedKind;
}>): Array<[string, string]> {
  if (kind === "jsx") {
    return _getJsxWitnesses({ path, markerIndex });
  }
  const marker = `avandarCoverage${markerIndex}`;
  const baseSections = /\.[jt]sx?$/.test(path)
    ? _getJavaScriptWitnesses(marker)
    : [];
  const optionalSections = [
    _getModuleWitness({ path, marker, markerIndex }),
    _getTestWitness({ path, source, marker }),
  ].filter((entry): entry is [string, string] => {
    return entry !== undefined;
  });
  return [...baseSections, ...optionalSections];
}
