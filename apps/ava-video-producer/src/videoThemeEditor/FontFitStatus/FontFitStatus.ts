import {
  VIDEO_FONT_REGISTRY,
  VideoFonts,
} from "../../videoTheme/videoFontRegistry/VideoFonts";
import type { FilmTextFitIssue } from "../../showcase/textFit/filmTextFit.types";
import type {
  FormattedFitDiagnostic,
  ThemeSavePolicy,
} from "./FontFitStatus.types";

function _formatFaceLabel(
  options: Readonly<{ fontId: string; instanceId: string }>,
): string {
  const entry = VideoFonts.isVideoFontId(options.fontId)
    ? VIDEO_FONT_REGISTRY[options.fontId]
    : undefined;
  const label = entry ? entry.label : options.fontId;
  return options.instanceId ? `${label} (${options.instanceId})` : label;
}

function _formatDiagnosticDetail(issue: Readonly<FilmTextFitIssue>): string {
  if (issue.codePoint !== undefined) {
    const hex = issue.codePoint.toString(16).toUpperCase().padStart(4, "0");
    return `Unsupported code point U+${hex}`;
  }
  if (issue.required !== undefined && issue.available !== undefined) {
    const required = Number(issue.required.toFixed(1));
    const available = Number(issue.available.toFixed(1));
    return `Required ${required} px vs available ${available} px`;
  }
  return issue.offendingText
    ? `Offending text: "${issue.offendingText}"`
    : issue.reason;
}

function _formatFitDiagnostic(
  issue: Readonly<FilmTextFitIssue>,
): FormattedFitDiagnostic {
  const face = _formatFaceLabel({
    fontId: issue.fontId,
    instanceId: issue.instanceId,
  });
  return {
    item: issue.item,
    field: issue.field,
    slotId: issue.slotId,
    tokenPath: issue.tokenPath,
    face,
    detail: _formatDiagnosticDetail(issue),
    message: issue.message,
  };
}

function _getThemeSavePolicy(
  options: Readonly<{
    hasCapabilityIssues: boolean;
    currentItemFitIssues: readonly FilmTextFitIssue[];
    catalogFailedCount: number;
  }>,
): ThemeSavePolicy {
  if (options.hasCapabilityIssues) {
    return {
      canSave: false,
      blockReason: "capability-invalid",
      hasFitWarning: false,
    };
  }
  const totalFailures = Math.max(
    options.catalogFailedCount,
    options.currentItemFitIssues.length > 0 ? 1 : 0,
  );
  if (totalFailures > 0) {
    const noun = totalFailures === 1 ? "fixture has" : "fixtures have";
    return {
      canSave: true,
      hasFitWarning: true,
      warningMessage: `Text fit warning: ${totalFailures} ${noun} overflow or coverage errors. You can still save this theme, but affected previews and exports remain blocked.`,
    };
  }
  return { canSave: true, hasFitWarning: false };
}

/**
 * Formats current-draft text-fit diagnostics and derives theme save policy
 * separating capability errors from fit-only warnings.
 */
export const FontFitStatus = {
  /** Formats one text-fit issue with item, field, slot, face, and bounds. */
  formatFitDiagnostic: _formatFitDiagnostic,
  /** Separates capability-invalid save refusal from fit-only save warning. */
  getThemeSavePolicy: _getThemeSavePolicy,
};
