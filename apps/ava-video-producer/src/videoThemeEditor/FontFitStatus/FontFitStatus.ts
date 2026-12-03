import {
  VIDEO_FONT_REGISTRY,
  VideoFonts,
} from "../../videoTheme/videoFontRegistry/VideoFonts";
import { formatFitCopyFromIssue } from "./formatFitCopyFromIssue";
import type { FilmTextFitIssue } from "../../showcase/textFit/filmTextFit.types";
import type { CatalogFitSnapshot } from "../catalogFitReport/catalogFitReport.types";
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
    return `Unsupported character U+${hex}`;
  }
  if (issue.required !== undefined && issue.available !== undefined) {
    const required = Number(issue.required.toFixed(1));
    const available = Number(issue.available.toFixed(1));
    return `Needs ${required} px, available ${available} px`;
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
  const copy = formatFitCopyFromIssue({ issue, face });
  return {
    item: issue.item,
    field: issue.field,
    slotId: issue.slotId,
    tokenPath: issue.tokenPath,
    reason: issue.reason,
    face,
    detail: _formatDiagnosticDetail(issue),
    message: issue.message,
    ...copy,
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
    const noun =
      totalFailures === 1 ? "animation example" : "animation examples";
    return {
      canSave: true,
      hasFitWarning: true,
      warningMessage:
        options.currentItemFitIssues.length === 0
          ? `The examples below don't fit. ${totalFailures} built-in ${noun} affected. You can still save this theme, but affected animations cannot preview or export until you adjust the font or text settings.`
          : `Text won't fit in ${totalFailures} built-in ${noun}. You can still save this theme, but affected animations cannot preview or export until you adjust the highlighted font or text settings.`,
    };
  }
  return { canSave: true, hasFitWarning: false };
}

function _formatCatalogSummary(snapshot: Readonly<CatalogFitSnapshot>): string {
  const { checked, total, pending, failed } = snapshot;
  const liveNote =
    "Any custom text you write is checked live when you preview it.";
  if (pending > 0) {
    const failedNote =
      failed > 0 ? ` (${failed} don't fit so far)` : " (all fitting so far)";
    return `Checking built-in animation examples: ${checked} of ${total} checked${failedNote}. ${liveNote}`;
  }
  if (failed === 0) {
    return `All ${checked} built-in animation examples fit this theme. ${liveNote}`;
  }
  const passing = Math.max(0, checked - failed);
  return `Built-in animation examples: ${passing} of ${checked} fit · ${failed} don't fit this theme yet. ${liveNote}`;
}

/**
 * Formats current-draft text-fit diagnostics and derives theme save policy
 * separating capability errors from fit-only warnings.
 */
export const FontFitStatus = {
  /** Formats one text-fit issue with plain-language cause and fix guidance. */
  formatFitDiagnostic: _formatFitDiagnostic,
  /** Separates capability-invalid save refusal from fit-only save warning. */
  getThemeSavePolicy: _getThemeSavePolicy,
  /** Formats background check progress in plain non-technical language. */
  formatCatalogSummary: _formatCatalogSummary,
};
