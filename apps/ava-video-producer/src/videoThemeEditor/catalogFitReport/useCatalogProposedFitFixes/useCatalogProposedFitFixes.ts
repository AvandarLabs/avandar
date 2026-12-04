import { prop } from "@avandar/utils";
import { useEffect, useMemo, useState } from "react";
import { createProposedFitFixesFromIssues } from "../../FontFitStatus/proposedFitFixes/createProposedFitFixesFromIssues";
import { selectChangedStockContracts } from "../catalogIncrementalHelpers";
import {
  copyCatalogFixtureWithId,
  makeCatalogFitFixturesFromContracts,
} from "../makeCatalogFitFixturesFromContracts";
import { startCatalogFixVerification } from "../startCatalogFixVerification/startCatalogFixVerification";
import type { VideoThemeLibrary } from "../../../videoTheme/videoTheme.types";
import type {
  CreateProposedFitFixesOptions,
  ProposedFitFix,
} from "../../FontFitStatus/proposedFitFixes/proposedFitFixes.types";
import type { ThemeDraft } from "../../ThemeDrafts/ThemeDrafts";
import type { CatalogFitSnapshot } from "../catalogFitReport.types";

const THEME_SCOPE = { kind: "theme" } as const;
type Options = Readonly<{
  library: VideoThemeLibrary;
  themeId: string;
  draft: ThemeDraft;
  report: CatalogFitSnapshot;
}>;
type Verified = {
  draft: ThemeDraft;
  report: CatalogFitSnapshot;
  fixes: ProposedFitFix[];
};

function _buildCandidateFixtures(
  options: Readonly<Options & { candidates: readonly ProposedFitFix[] }>,
) {
  const { library, themeId, report, candidates } = options;
  const contracts = selectChangedStockContracts([
    ...new Set(report.failedExamples.map(prop("presetId"))),
  ]);
  if (!contracts) {
    return undefined;
  }
  const failedIds = new Set(report.failedIds);
  return candidates.flatMap((candidate, index) => {
    return makeCatalogFitFixturesFromContracts({
      library,
      themeId,
      draft: candidate.draft,
      revision: report.revision,
      contracts,
      excludeLegacyScriptStressFixtures: true,
    })
      .filter((fixture) => {
        return failedIds.has(fixture.id);
      })
      .map((fixture) => {
        return copyCatalogFixtureWithId(fixture, `${index}:${fixture.id}`);
      });
  });
}

function _rankVerifiedFixes(
  options: Readonly<{
    snapshot: CatalogFitSnapshot;
    candidates: readonly ProposedFitFix[];
    request: CreateProposedFitFixesOptions;
  }>,
): ProposedFitFix[] {
  const counts = new Map<string, number>();
  options.snapshot.failedExamples.forEach((failure) => {
    const index = Number(failure.id.split(":")[0]);
    const key = JSON.stringify(options.candidates[index].draft);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  return createProposedFitFixesFromIssues({
    ...options.request,
    evaluateDraft: (candidateDraft) => {
      const issueCount = counts.get(JSON.stringify(candidateDraft)) ?? 0;
      return { ok: issueCount === 0, issueCount };
    },
  });
}

/** Generates suggestions and verifies examples in idle chunks. */
export function useCatalogProposedFitFixes({
  library,
  themeId,
  draft,
  report,
}: Options): ProposedFitFix[] {
  const request = useMemo(() => {
    return {
      library,
      themeId,
      draft,
      scope: THEME_SCOPE,
      issues: report.isComplete
        ? report.failedExamples.flatMap((example) => {
            return example.issues;
          })
        : [],
      evaluationExampleCount: report.failed,
    };
  }, [library, themeId, draft, report]);
  const candidates = useMemo(() => {
    return createProposedFitFixesFromIssues({
      ...request,
      maxFixes: Number.MAX_SAFE_INTEGER,
    });
  }, [request]);
  const [verified, setVerified] = useState<Verified>();
  useEffect(
    function verifyCatalogFixes() {
      if (!report.isComplete || !report.failed || !candidates.length) {
        return;
      }
      const fixtures = _buildCandidateFixtures({
        library,
        themeId,
        draft,
        report,
        candidates,
      });
      if (!fixtures) {
        return;
      }
      return startCatalogFixVerification({
        fixtures,
        onComplete: (snapshot) => {
          const fixes = _rankVerifiedFixes({ snapshot, candidates, request });
          setVerified({ draft, report, fixes });
        },
      });
    },
    [library, themeId, draft, report, request, candidates],
  );
  return verified?.draft === draft && verified.report === report
    ? verified.fixes
    : candidates.slice(0, 3);
}
