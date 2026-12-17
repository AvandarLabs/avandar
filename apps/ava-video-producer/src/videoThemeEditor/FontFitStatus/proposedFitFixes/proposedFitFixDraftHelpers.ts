import { capitalize } from "@avandar/utils";
import { getValueAtPath } from "../../../videoTheme/getValueAtPath";
import { ThemeReferences } from "../../../videoTheme/ThemeReferences/ThemeReferences";
import { getCompositeFieldsFromValue } from "../../controls/roleValueHelpers/roleValueHelpers";
import { CustomScaleKeys } from "../../CustomScaleKeys/CustomScaleKeys";
import { getDocumentPathFromTokenPath } from "../../getDocumentPathFromTokenPath/getDocumentPathFromTokenPath";
import { isRecord } from "../../isRecord";
import {
  ThemeDrafts,
  type ThemeDraft,
  type ThemeEditScope,
} from "../../ThemeDrafts/ThemeDrafts";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../../videoTheme/videoTheme.types";

/** Parsed Mantine pixel font-size scale entry. */
export type FontSizeScaleEntry = Readonly<{
  key: string;
  reference: string;
  px: number;
}>;

/** Parsed Mantine unitless line-height scale entry. */
export type LineHeightScaleEntry = Readonly<{
  key: string;
  reference: string;
  multiplier: number;
}>;

/** Returns sorted numeric `fontSizes` scale entries from a merged theme. */
export function listSortedFontSizeEntries(
  merged: Readonly<Record<string, unknown>>,
): FontSizeScaleEntry[] {
  const scale = isRecord(merged.fontSizes) ? merged.fontSizes : {};
  return Object.entries(scale)
    .flatMap(([key, raw]) => {
      const px = Number.parseFloat(String(raw));
      return Number.isFinite(px) && px > 0
        ? [{ key, reference: `$fontSizes.${key}`, px }]
        : [];
    })
    .sort((first, second) => {
      return first.px - second.px;
    });
}

/** Returns sorted numeric `lineHeights` scale entries from a merged theme. */
export function listSortedLineHeightEntries(
  merged: Readonly<Record<string, unknown>>,
): LineHeightScaleEntry[] {
  const scale = isRecord(merged.lineHeights) ? merged.lineHeights : {};
  return Object.entries(scale)
    .flatMap(([key, raw]) => {
      const multiplier = Number.parseFloat(String(raw));
      return Number.isFinite(multiplier) && multiplier > 0
        ? [{ key, reference: `$lineHeights.${key}`, multiplier }]
        : [];
    })
    .sort((first, second) => {
      return first.multiplier - second.multiplier;
    });
}

/**
 * Resolves a semantic `text.graphic.*` or `text.stage.*` role style if valid.
 */
export function getResolvedRoleStyle(
  theme: Readonly<ResolvedVideoTheme>,
  tokenPath: string,
): ResolvedTypeStyle | undefined {
  const segments = tokenPath.split(".");
  if (segments.length !== 3 || segments[0] !== "text") {
    return undefined;
  }
  const group = segments[1];
  const roleKey = segments[2];
  if (group === "graphic") {
    return (
      theme.semantic.text.graphic as Readonly<Record<string, ResolvedTypeStyle>>
    )[roleKey];
  }
  if (group === "stage") {
    return (
      theme.semantic.text.stage as Readonly<Record<string, ResolvedTypeStyle>>
    )[roleKey];
  }
  return undefined;
}

/** Formats a semantic `text.*` path into a short user-facing role label. */
export function formatRoleLabelFromTokenPath(tokenPath: string): string {
  const lastSegment = tokenPath.split(".").at(-1) ?? "";
  return capitalize(CustomScaleKeys.humanizeScaleKey(lastSegment));
}

/** Finds unique `$atomic.fontFamily.*` paths referenced by the given roles. */
export function findLinkedAtomicFontPaths(
  options: Readonly<{
    merged: Readonly<Record<string, unknown>>;
    rolePaths: readonly string[];
  }>,
): string[] {
  const { merged, rolePaths } = options;
  const linked = new Set<string>();
  rolePaths.forEach((rolePath) => {
    const raw = getValueAtPath({
      source: merged,
      path: getDocumentPathFromTokenPath(rolePath),
    });
    const family = isRecord(raw) ? raw.family : undefined;
    if (
      typeof family === "string" &&
      ThemeReferences.isTokenReference(family)
    ) {
      const target = ThemeReferences.getTargetFromTokenReference(family);
      if (target.tier === "atomic" && target.path[0] === "fontFamily") {
        linked.add(`atomic.${target.path.join(".")}`);
      }
    }
  });
  return [...linked];
}

type SetCompositeFieldOnRolesOptions = {
  draft: ThemeDraft;
  scope: ThemeEditScope;
  merged: Readonly<Record<string, unknown>>;
  rolePaths: readonly string[];
  fieldName: string;
  getFieldValue: (rolePath: string) => unknown;
};

/**
 * Updates one composite field across semantic `text.*` roles while preserving
 * sibling fields.
 */
export function setCompositeFieldOnRolesInDraft(
  options: Readonly<SetCompositeFieldOnRolesOptions>,
): ThemeDraft | undefined {
  const { draft, scope, merged, rolePaths, fieldName, getFieldValue } = options;
  let updated = draft;
  let hasChanges = false;
  rolePaths.forEach((rolePath) => {
    const raw = getValueAtPath({
      source: merged,
      path: getDocumentPathFromTokenPath(rolePath),
    });
    if (!isRecord(raw)) {
      return;
    }
    const nextValue = getFieldValue(rolePath);
    if (nextValue === undefined || raw[fieldName] === nextValue) {
      return;
    }
    const composite = getCompositeFieldsFromValue(raw);
    updated = ThemeDrafts.setTokenInDraft({
      draft: updated,
      scope,
      tokenPath: rolePath,
      value: { ...composite, [fieldName]: nextValue },
    });
    hasChanges = true;
  });
  return hasChanges ? updated : undefined;
}
