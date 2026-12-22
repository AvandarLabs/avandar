import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";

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
  switch (outcome) {
    case "skipped":
      return i18n._(
        msg`The query result is shown. The dashboard was not renamed.`,
      );
    case "skipped_empty":
      return i18n._(
        msg`The query returned no rows. The dashboard was not renamed.`,
      );
    case "skipped_failed":
      return i18n._(msg`The query failed. The dashboard was not renamed.`);
    case "applied":
    case "fallback":
      return i18n._(
        msg`Renamed this dashboard to "${title}". Remember to Save your changes.`,
      );
    case "unchanged":
      return i18n._(msg`This dashboard is already named "${title}".`);
    case "pending":
      return i18n._(
        msg`Ready to rename the dashboard to "${title}". Confirm below to save.`,
      );
    case "unavailable":
      return i18n._(msg`That dashboard is no longer available to rename.`);
    case "open_dashboard":
      return i18n._(msg`Open that dashboard first to rename it.`);
    case "failed":
      return i18n._(msg`Could not rename the dashboard.`);
  }
}

function _insertCopy(outcome: DashboardEditCopyOutcome): string {
  switch (outcome) {
    case "skipped":
      return i18n._(
        msg`The query result is shown. No block was added to the dashboard.`,
      );
    case "skipped_empty":
      return i18n._(
        msg`The query returned no rows. No block was added to the dashboard.`,
      );
    case "skipped_failed":
      return i18n._(
        msg`The query failed. No block was added to the dashboard.`,
      );
    case "applied":
      return i18n._(
        msg`Added the block to your dashboard. Remember to Save your changes.`,
      );
    case "fallback":
      return i18n._(
        msg`Could not find that position, so I added the block at the bottom of your dashboard. Remember to Save your changes.`,
      );
    case "unchanged":
      return i18n._(msg`That block is already on your dashboard.`);
    case "pending":
      return i18n._(
        msg`Ready to add the block to the dashboard. Confirm below to save.`,
      );
    case "unavailable":
      return i18n._(msg`That dashboard is no longer available to edit.`);
    case "open_dashboard":
      return i18n._(
        msg`Open that dashboard first so I can place the block relative to its content.`,
      );
    case "failed":
      return i18n._(msg`Could not add the block to the dashboard.`);
  }
}

/**
 * Localized confirmation or status copy for a dashboard rename or block
 * insertion across hosted chat and Data Agent paths.
 */
export function dashboardEditCopy(options: {
  kind: "rename" | "insert";
  title?: string;
  outcome: DashboardEditCopyOutcome;
}): string {
  if (options.kind === "rename") {
    return _renameCopy({
      title: options.title ?? "",
      outcome: options.outcome,
    });
  }
  return _insertCopy(options.outcome);
}

/** Localized rename history text that never carries the device-local title. */
export function dashboardEditModelText(
  options: Readonly<Parameters<typeof dashboardEditCopy>[0]>,
): string {
  return dashboardEditCopy({ ...options, title: "[dashboard]" });
}

/**
 * Removes titles from recognizable current-locale or English legacy rename
 * confirmations before hosted history, recap, or title generation reads them.
 * Stored model text takes priority at the history reader. Display is untouched.
 */
export function maskLegacyDashboardRenameText(text: string): string {
  const title = "__dashboard_title__";
  const localized = (["applied", "unchanged", "pending"] as const).map(
    (outcome) => {
      return dashboardEditCopy({ kind: "rename", title, outcome });
    },
  );
  const english = [
    `Renamed this dashboard to "${title}". Remember to Save your changes.`,
    `This dashboard is already named "${title}".`,
    `Ready to rename the dashboard to "${title}". Confirm below to save.`,
    `Renamed this dashboard to "${title}".`,
    `Ready to rename the dashboard to "${title}".`,
  ];
  const templates = [...new Set([...localized, ...english])].map((template) => {
    const [prefix = "", suffix = ""] = template.split(title);
    return { prefix, suffix, safe: template.replaceAll(title, "[dashboard]") };
  });
  return text
    .split(/(\r?\n)/)
    .map((line) => {
      const normalized = line.trim().toLowerCase();
      const recognizable = templates.filter((template) => {
        return normalized.startsWith(template.prefix.toLowerCase());
      });
      const complete = recognizable.find((template) => {
        return normalized.endsWith(template.suffix.toLowerCase());
      });
      // A quote-period inside a title cannot end the span early. If the final
      // suffix is ambiguous, discard the recognizable line's entire title span.
      return (complete ?? recognizable[0])?.safe ?? line;
    })
    .join("");
}
