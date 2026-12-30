import type { FilmTextFitIssue } from "../../../showcase/textFit/filmTextFit.types";
import type {
  ResolvedVideoTheme,
  VideoThemeLibrary,
} from "../../../videoTheme/videoTheme.types";
import type { ThemeDraft, ThemeEditScope } from "../../ThemeDrafts/ThemeDrafts";

/** One-click proposed token fix generated from active text-fit issues. */
export type ProposedFitFix = Readonly<{
  id: string;
  title: string;
  description: string;
  draft: ThemeDraft;
  isVerifiedFix: boolean;
}>;

/** Live evaluation outcome used to verify and rank proposed fix drafts. */
export type ProposedFitFixEvaluation = Readonly<{
  ok: boolean;
  issueCount: number;
}>;

/** Input options for generating one-click text-fit fixes. */
export type CreateProposedFitFixesOptions = Readonly<{
  library: VideoThemeLibrary;
  themeId: string;
  draft: ThemeDraft;
  scope: ThemeEditScope;
  issues: readonly FilmTextFitIssue[];
  evaluateDraft?: (candidateDraft: ThemeDraft) => ProposedFitFixEvaluation;
  maxFixes?: number;
  evaluationExampleCount?: number;
}>;

/** Internal unverified candidate fix before schema and live-fit filtering. */
export type ProposedFixCandidate = Readonly<{
  id: string;
  title: string;
  description: string;
  draft: ThemeDraft;
}>;

/** Resolved draft context shared by candidate-fix builders. */
export type ProposedFixBuildContext = Readonly<{
  draft: ThemeDraft;
  scope: ThemeEditScope;
  merged: Readonly<Record<string, unknown>>;
  theme: ResolvedVideoTheme;
  issues: readonly FilmTextFitIssue[];
  rolePaths: readonly string[];
}>;
