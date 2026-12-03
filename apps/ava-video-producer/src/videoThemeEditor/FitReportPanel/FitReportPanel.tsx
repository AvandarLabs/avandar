import { Button, Group, Stack, Text } from "@mantine/core";
import { formatCapabilityDiagnostic } from "../FontFitStatus/capabilityIssues/capabilityIssueGuidance";
import { FontFitStatus } from "../FontFitStatus/FontFitStatus";
import { CurrentFitDiagnostics } from "./CurrentFitDiagnostics/CurrentFitDiagnostics";
import css from "./FitReportPanel.module.css";
import { ProposedFitFixesList } from "./ProposedFitFixesList/ProposedFitFixesList";
import type { FilmTextFitIssue } from "../../showcase/textFit/filmTextFit.types";
import type { VideoThemeIssue } from "../../videoTheme/videoTheme.types";
import type { CatalogFitSnapshot } from "../catalogFitReport/catalogFitReport.types";
import type { ThemeSavePolicy } from "../FontFitStatus/FontFitStatus.types";
import type { ProposedFitFix } from "../FontFitStatus/proposedFitFixes/proposedFitFixes.types";
import type { ReactNode } from "react";

const EMPTY_CAPABILITY_ISSUES: readonly VideoThemeIssue[] = [];
const EMPTY_PROPOSED_FIXES: readonly ProposedFitFix[] = [];

type Props = {
  currentFitIssues: readonly FilmTextFitIssue[];
  capabilityIssues?: readonly VideoThemeIssue[];
  catalogReport: CatalogFitSnapshot;
  savePolicy: ThemeSavePolicy;
  proposedFixes?: readonly ProposedFitFix[];
  catalogFixes?: readonly ProposedFitFix[];
  onOpenExample?: (presetId: string, fixtureId: string) => void;
  capabilityFixes?: readonly ProposedFitFix[];
  onApplyFix?: (fix: ProposedFitFix) => void;
};

const MAX_DISPLAYED_ISSUES = 3;

/**
 * Displays active capability errors and text-fit diagnostics first,
 * save-with-warning notices for fit-only failures, and background motion check
 * counts.
 */
export function FitReportPanel({
  currentFitIssues,
  capabilityIssues = EMPTY_CAPABILITY_ISSUES,
  catalogReport,
  savePolicy,
  proposedFixes = EMPTY_PROPOSED_FIXES,
  capabilityFixes = EMPTY_PROPOSED_FIXES,
  catalogFixes = EMPTY_PROPOSED_FIXES,
  onOpenExample,
  onApplyFix,
}: Readonly<Props>): ReactNode {
  const capabilityDiagnostics = capabilityIssues
    .slice(0, MAX_DISPLAYED_ISSUES)
    .map(formatCapabilityDiagnostic);
  const diagnostics = currentFitIssues
    .slice(0, MAX_DISPLAYED_ISSUES)
    .map(FontFitStatus.formatFitDiagnostic);
  const hasCatalog = catalogReport.total > 0;
  if (
    capabilityDiagnostics.length === 0 &&
    diagnostics.length === 0 &&
    !savePolicy.hasFitWarning &&
    !hasCatalog
  ) {
    return null;
  }
  return (
    <div className={css.fitReportPanel}>
      <CurrentFitDiagnostics
        kind="capability"
        diagnostics={capabilityDiagnostics}
        totalCount={capabilityIssues.length}
        proposedFixes={capabilityFixes}
        onApplyFix={onApplyFix}
      />
      <CurrentFitDiagnostics
        diagnostics={diagnostics}
        totalCount={currentFitIssues.length}
        proposedFixes={proposedFixes}
        onApplyFix={onApplyFix}
      />
      {savePolicy.hasFitWarning && savePolicy.warningMessage ? (
        <p
          className={css.fitReportPanelWarning}
          role="status"
          data-fit-save-warning="true"
        >
          {savePolicy.warningMessage}
        </p>
      ) : null}
      {catalogReport.failedExamples.length > 0 ? (
        <Stack gap="xs" className={css.catalogExamples}>
          {catalogReport.failedExamples.slice(0, 5).map((example) => {
            const diagnostic = FontFitStatus.formatFitDiagnostic(
              example.issues[0],
            );
            return (
              <Group key={example.id} justify="space-between" wrap="nowrap">
                <div>
                  <Text size="sm" fw={600}>
                    {example.label}
                  </Text>
                  <Text size="xs">
                    {diagnostic.field}: {diagnostic.face}. {diagnostic.detail}
                  </Text>
                </div>
                {onOpenExample ? (
                  <Button
                    size="compact-xs"
                    variant="subtle"
                    onClick={() => {
                      return onOpenExample(example.presetId, example.fixtureId);
                    }}
                  >
                    Open
                  </Button>
                ) : null}
              </Group>
            );
          })}
          {catalogReport.failedExamples.length > 5 ? (
            <Text size="xs">
              and {catalogReport.failedExamples.length - 5} more
            </Text>
          ) : null}
          {onApplyFix ? (
            <ProposedFitFixesList
              fixes={catalogFixes}
              onApplyFix={onApplyFix}
            />
          ) : null}
        </Stack>
      ) : null}
      {hasCatalog ? (
        <p
          className={css.fitReportPanelCatalog}
          role="status"
          aria-live="polite"
          data-catalog-fit-report="true"
        >
          {FontFitStatus.formatCatalogSummary(catalogReport)}
        </p>
      ) : null}
    </div>
  );
}
