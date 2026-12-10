import { pick, prop } from "@avandar/utils";
import { useEffect, useMemo, useState } from "react";
import { stockContracts } from "../../stock/registry/stockContracts";
import { createProposedFitFixesFromIssues } from "../FontFitStatus/proposedFitFixes/createProposedFitFixesFromIssues";
import { copyCatalogFixtureWithId } from "./catalogFixtureHelpers";
import { makeCatalogFitFixturesFromContracts } from "./makeCatalogFitFixturesFromContracts";
import { startCatalogFixVerification } from "./startCatalogFixVerification/startCatalogFixVerification";
import type { StockPresetId } from "../../stock/contracts/StockContract.types";
import type { VideoThemeLibrary } from "../../videoTheme/videoTheme.types";
import type {
  CreateProposedFitFixesOptions,
  ProposedFitFix,
} from "../FontFitStatus/proposedFitFixes/proposedFitFixes.types";
import type { ThemeDraft } from "../ThemeDrafts/ThemeDrafts";
import type { CatalogFitSnapshot } from "./catalogFitReport.types";

type Options = {
  library: VideoThemeLibrary;
  themeId: string;
  draft: ThemeDraft;
  report: CatalogFitSnapshot;
};

type CandidateFixturesOptions = Options & {
  candidates: readonly ProposedFitFix[];
};

type RankFixesOptions = {
  snapshot: CatalogFitSnapshot;
  candidates: readonly ProposedFitFix[];
  request: CreateProposedFitFixesOptions;
};

type VerifiedFixes = {
  draft: ThemeDraft;
  report: CatalogFitSnapshot;
  fixes: ProposedFitFix[];
};

type StartVerificationOptions = CandidateFixturesOptions & {
  request: CreateProposedFitFixesOptions;
  setVerified: (verified: VerifiedFixes) => void;
};

/** The fix request a completed catalog report asks suggestions for. */
function _buildFixRequest({
  library,
  themeId,
  draft,
  report,
}: Readonly<Options>): CreateProposedFitFixesOptions {
  return {
    library,
    themeId,
    draft,
    scope: { kind: "theme" },
    issues: report.isComplete
      ? report.failedExamples.flatMap((example) => {
          return example.issues;
        })
      : [],
    evaluationExampleCount: report.failed,
  };
}

/** Every suggestion the request can produce, unranked, to be verified. */
function _createCandidateFixes(
  request: Readonly<CreateProposedFitFixesOptions>,
): ProposedFitFix[] {
  return createProposedFitFixesFromIssues({
    ...request,
    maxFixes: Number.MAX_SAFE_INTEGER,
  });
}

function _buildCandidateFixtures(options: Readonly<CandidateFixturesOptions>) {
  const { library, themeId, report, candidates } = options;
  const presetIds = [...new Set(report.failedExamples.map(prop("presetId")))];
  if (
    presetIds.length === 0 ||
    !presetIds.every((presetId): presetId is StockPresetId => {
      return presetId in stockContracts;
    })
  ) {
    return undefined;
  }
  const contracts = pick(stockContracts, presetIds);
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
        return copyCatalogFixtureWithId({
          fixture,
          id: `${index}:${fixture.id}`,
        });
      });
  });
}

function _rankVerifiedFixes({
  snapshot,
  candidates,
  request,
}: Readonly<RankFixesOptions>): ProposedFitFix[] {
  const failingExampleCountByDraftKey = new Map<string, number>();
  snapshot.failedExamples.forEach((failure) => {
    const candidateIndex = Number(failure.id.split(":")[0]);
    const draftKey = JSON.stringify(candidates[candidateIndex].draft);
    failingExampleCountByDraftKey.set(
      draftKey,
      (failingExampleCountByDraftKey.get(draftKey) ?? 0) + 1,
    );
  });
  return createProposedFitFixesFromIssues({
    ...request,
    evaluateDraft: (candidateDraft) => {
      const issueCount =
        failingExampleCountByDraftKey.get(JSON.stringify(candidateDraft)) ?? 0;
      return { ok: issueCount === 0, issueCount };
    },
  });
}

/**
 * Verifies the candidate fixes against the report's failing examples, then
 * reports the ranked fixes. Returns the cancel callback, or `undefined` when
 * there is nothing to verify.
 */
function _startFixVerification(
  options: Readonly<StartVerificationOptions>,
): (() => void) | undefined {
  const { library, themeId, draft, report, candidates, request, setVerified } =
    options;
  const fixtures = _buildCandidateFixtures({
    library,
    themeId,
    draft,
    report,
    candidates,
  });
  if (!fixtures) {
    return undefined;
  }
  return startCatalogFixVerification({
    fixtures,
    onComplete: (snapshot) => {
      const fixes = _rankVerifiedFixes({ snapshot, candidates, request });
      setVerified({ draft, report, fixes });
    },
  });
}

/** Generates suggestions and verifies examples in idle chunks. */
export function useCatalogProposedFitFixes({
  library,
  themeId,
  draft,
  report,
}: Readonly<Options>): ProposedFitFix[] {
  const request = useMemo(() => {
    return _buildFixRequest({ library, themeId, draft, report });
  }, [library, themeId, draft, report]);
  const candidates = useMemo(() => {
    return _createCandidateFixes(request);
  }, [request]);
  const [verified, setVerified] = useState<VerifiedFixes>();
  useEffect(
    function verifyCatalogFixes() {
      if (!report.isComplete || !report.failed || !candidates.length) {
        return;
      }
      return _startFixVerification({
        library,
        themeId,
        draft,
        report,
        candidates,
        request,
        setVerified,
      });
    },
    [library, themeId, draft, report, request, candidates],
  );
  return verified?.draft === draft && verified.report === report
    ? verified.fixes
    : candidates.slice(0, 3);
}
