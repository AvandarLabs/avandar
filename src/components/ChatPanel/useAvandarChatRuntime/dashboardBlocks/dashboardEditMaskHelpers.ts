import { dashboardEditCopy } from "@/components/ChatPanel/copy/dashboardEditCopy";

/** Localized rename history text that never carries the device-local title. */
export function makeModelTextFromDashboardEditOutcome(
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
