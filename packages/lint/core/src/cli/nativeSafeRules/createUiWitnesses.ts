/* oxlint-disable import/extensions -- Node needs source extensions. */
import { getTestWitnessContextFromSource } from "./getTestWitnessContextFromSource.ts";
import type { SeedKind } from "./nativeSafeRules.types.ts";

function _getJsxWitnesses({
  path,
  markerIndex,
}: Readonly<{ path: string; markerIndex: number }>): Array<
  readonly [string, string]
> {
  if (!/\.[jt]sx$/.test(path)) {
    return [];
  }
  const marker = `avandarCoverage${markerIndex}`;
  return [
    ["jsx-render-helpers", `
function _${marker}Render() { return <i />; }
function AvandarCoverage${markerIndex}Owner() { return <>{_${marker}Render()}</>; }
`],
    ["jsx-display-text", `\nconst ${marker}Text = <span>Save</span>;\n`],
    ["jsx-display-props", `\nconst ${marker}Input = <input placeholder="Search" />;\n`],
    ["static-style-objects", `\nconst ${marker}Style = <div style={{color:"red"}} />;\n`],
    ["tailwind-class-tokens", `\nconst ${marker}Class = <div className="w-full" />;\n`],
  ];
}

function _getJavaScriptWitnesses(marker: string): Array<
  readonly [string, string]
> {
  return [
    ["multiline-effects", `
import { useEffect as use${marker}Effect } from "react";
use${marker}Effect(() => {
  console.log(1);
}, []);
`],
    ["notification-copy", `
import { notifySuccess as ${marker}Notify } from "@/utils/notifications/notify";
${marker}Notify("Saved");
`],
    ["translation-function-escape", `
import { t as ${marker}Translator } from "@lingui/core/macro";
function _${marker}Consume(value) { return value; }
_${marker}Consume(${marker}Translator);
`],
  ];
}

/**
 * Builds the independently ranged guided UI and Vitest witnesses for
 * createNativeSeedFromSource. Names derive from its collision-free marker.
 */
export function createUiWitnesses({
  path,
  source,
  markerIndex,
  kind,
}: Readonly<{
  path: string;
  source: string;
  markerIndex: number;
  kind: SeedKind;
}>): Array<readonly [string, string]> {
  const marker = `avandarCoverage${markerIndex}`;
  if (kind === "jsx") {
    return _getJsxWitnesses({ path, markerIndex });
  }
  const sections = /\.[jt]sx?$/.test(path)
    ? _getJavaScriptWitnesses(marker)
    : [];
  if (/\.tsx?$/.test(path) && !path.endsWith(".d.ts")) {
    sections.push(["stateless-module-builders", `
import { createModule as ${marker}Make } from "@avandar/modules";
const AvandarCoverage${markerIndex}Module = ${marker}Make("Coverage", {
  builder: () => ({ count: 1 }),
});
`]);
  }
  if (/\.(?:test|spec)\.(?:[jt]sx?|mjs)$/.test(path)) {
    const { hasNonVitestTests, vitestBinding } =
      getTestWitnessContextFromSource(source);
    if (!hasNonVitestTests && vitestBinding) {
      sections.push(["closed-tautologies", `
import { expect as expect${marker} } from "vitest";
${vitestBinding}("coverage assertion", () => {
  expect${marker}(true).toBe(true);
});
`]);
    }
  }
  return sections;
}
