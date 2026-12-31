import { matchLiteral } from "@avandar/utils";
import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { match, P } from "ts-pattern";

/** Outcome of a dashboard rename or block insertion shown to the user. */
export type DashboardEditCopyOutcome =
  | "skipped"
  | "skipped_empty"
  | "skipped_failed"
  | "applied"
  | "fallback"
  | "unchanged"
  | "pending"
  | "unavailable"
  | "failed"
  | "open_dashboard";

function _renameCopy(options: {
  title: string;
  outcome: DashboardEditCopyOutcome;
}): string {
  const { title, outcome } = options;
  return i18n._(
    match(outcome)
      .with("skipped", () => {
        return msg`The query result is shown. The dashboard was not renamed.`;
      })
      .with("skipped_empty", () => {
        return msg`The query returned no rows. The dashboard was not renamed.`;
      })
      .with("skipped_failed", () => {
        return msg`The query failed. The dashboard was not renamed.`;
      })
      .with(P.union("applied", "fallback"), () => {
        return msg`Renamed this dashboard to "${title}". Remember to Save your changes.`;
      })
      .with("unchanged", () => {
        return msg`This dashboard is already named "${title}".`;
      })
      .with("pending", () => {
        return msg`Ready to rename the dashboard to "${title}". Confirm below to save.`;
      })
      .with("unavailable", () => {
        return msg`That dashboard is no longer available to rename.`;
      })
      .with("open_dashboard", () => {
        return msg`Open that dashboard first to rename it.`;
      })
      .with("failed", () => {
        return msg`Could not rename the dashboard.`;
      })
      .exhaustive(),
  );
}

function _insertCopy(outcome: DashboardEditCopyOutcome): string {
  return i18n._(
    matchLiteral(outcome, {
      skipped: msg`The query result is shown. No block was added to the dashboard.`,
      skipped_empty: msg`The query returned no rows. No block was added to the dashboard.`,
      skipped_failed: msg`The query failed. No block was added to the dashboard.`,
      applied: msg`Added the block to your dashboard. Remember to Save your changes.`,
      fallback: msg`Could not find that position, so I added the block at the bottom of your dashboard. Remember to Save your changes.`,
      unchanged: msg`That block is already on your dashboard.`,
      pending: msg`Ready to add the block to the dashboard. Confirm below to save.`,
      unavailable: msg`That dashboard is no longer available to edit.`,
      open_dashboard: msg`Open that dashboard first so I can place the block relative to its content.`,
      failed: msg`Could not add the block to the dashboard.`,
    }),
  );
}

/**
 * Localized confirmation or status copy for a dashboard rename or block
 * insertion across hosted chat and Data Agent paths.
 */
export function dashboardEditCopy({
  kind,
  title = "",
  outcome,
}: Readonly<{
  kind: "rename" | "insert";
  title?: string;
  outcome: DashboardEditCopyOutcome;
}>): string {
  return kind === "rename"
    ? _renameCopy({ title, outcome })
    : _insertCopy(outcome);
}
