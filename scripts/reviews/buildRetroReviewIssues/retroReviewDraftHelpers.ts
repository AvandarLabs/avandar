/** One feature of the feature log: its table row plus its section's text. */
export type ReviewFeature = Readonly<{
  id: string;
  title: string;
  section: string;
}>;

/** The order reviews are worked in: security first, then data, then UI. */
export type ReviewTier = "security" | "data" | "ui";

/** A GitHub issue ready to be created with `gh issue create`. */
export type RetroReviewIssue = Readonly<{
  title: string;
  labels: readonly string[];
  body: string;
}>;

const FEATURE_ROW_REGEX = /^\| (F\d+) \| (.+?) \| (.*)\|$/;
const SECTION_HEADING_REGEX = /^## (F\d+): /;
const SECURITY_REGEX = /\b(RLS|polic(?:y|ies)|anon|security definer|grant)/i;
const DATA_REGEX = /supabase\/(?:migrations|schemas)|\bmigration|\bsync\b/i;

/** Repo-relative path of the feature log consumed by the draft builder. */
export const FEATURE_LOG_PATH = "docs/measles-demo/pr-feature-log.md";

const REPO_URL = "https://github.com/AvandarLabs/avandar";

/** Every review tier, in the order the issues are created and worked. */
export const REVIEW_TIERS: readonly ReviewTier[] = ["security", "data", "ui"];

/** The flags that take a value. Each must be followed by one. */
const VALUE_FLAGS: readonly string[] = ["--sha", "--out"];

/** A file an earlier run wrote: one F<n>.json per feature, or order.md. */
const DRAFT_FILE_NAME_REGEX = /^(?:F\d+\.json|order\.md)$/;

/**
 * Maps each feature id to the text under its `## F<n>:` heading, up to the
 * next `## ` heading of any kind.
 */
function _getSectionsById(markdown: string): ReadonlyMap<string, string> {
  const lines = markdown.split("\n");
  const headingIndexes = lines.flatMap((line, index) => {
    return line.startsWith("## ") ? [index] : [];
  });
  return new Map(
    headingIndexes.flatMap((headingIndex, position) => {
      const id = SECTION_HEADING_REGEX.exec(lines[headingIndex] ?? "")?.[1];
      if (id === undefined) {
        return [];
      }
      const endIndex = headingIndexes[position + 1] ?? lines.length;
      const sectionText = lines.slice(headingIndex + 1, endIndex).join("\n");
      return [[id, sectionText.trim()] as const];
    }),
  );
}

/**
 * Reads every feature row of the feature log's table, with the text of the
 * feature's own section. A row whose status starts with `dropped` is left out:
 * it never shipped as that feature, so there is nothing to review under its
 * name.
 */
export function getFeaturesFromFeatureLog(
  markdown: string,
): readonly ReviewFeature[] {
  const sectionsById = _getSectionsById(markdown);
  return markdown.split("\n").flatMap((line) => {
    const match = FEATURE_ROW_REGEX.exec(line);
    if (match === null) {
      return [];
    }
    const [, id = "", title = "", restOfRow = ""] = match;
    const status = restOfRow.split("|")[0]?.trim() ?? "";
    if (status.startsWith("dropped")) {
      return [];
    }
    return [{ id, title, section: sectionsById.get(id) ?? "" }];
  });
}

/**
 * Sorts a feature into a review tier from what its section mentions, so the
 * riskiest features are reviewed first: access rules before data changes,
 * and data changes before UI.
 */
export function getReviewTierFromSection(section: string): ReviewTier {
  if (SECURITY_REGEX.test(section)) {
    return "security";
  }
  return DATA_REGEX.test(section) ? "data" : "ui";
}

/**
 * Orders features for review: every security feature, then data, then UI,
 * keeping the feature log's order inside a tier. Issues are created and
 * worked in this order, so the riskiest code is read first.
 */
export function getFeaturesInReviewOrder(
  features: readonly ReviewFeature[],
): readonly ReviewFeature[] {
  return REVIEW_TIERS.flatMap((tier) => {
    return features.filter((feature) => {
      return getReviewTierFromSection(feature.section) === tier;
    });
  });
}

/**
 * Builds the public review issue for one feature, pinned to a commit, so
 * every link in it keeps pointing at the code that was reviewed.
 */
export function createRetroReviewIssueFromFeature(
  options: Readonly<{ feature: ReviewFeature; pinnedSha: string }>,
): RetroReviewIssue {
  const { feature, pinnedSha } = options;
  const tier = getReviewTierFromSection(feature.section);
  const logUrl = `${REPO_URL}/blob/${pinnedSha}/${FEATURE_LOG_PATH}`;
  return {
    title: `Retro review ${feature.id}: ${feature.title}`,
    labels: ["retro-review", `retro-review:${tier}`],
    body: [
      "This feature reached `develop` without a pull request review.",
      "It is reviewed here, after the fact. See docs/reviews/README.md.",
      "",
      `- Feature log entry: ${logUrl} (section ${feature.id})`,
      `- Code pinned at: ${REPO_URL}/tree/${pinnedSha}`,
      `- Review tier: ${tier}`,
      "",
      "## Findings",
      "",
      "None recorded yet. Each finding cites a permalink at the pinned commit.",
    ].join("\n"),
  };
}

/**
 * Finds the first value flag (`--sha` or `--out`) given with no value after
 * it: last in the arguments, or followed by another flag. Returns undefined
 * when every value flag present has a value.
 */
export function getFlagWithoutValue(
  args: readonly string[],
): string | undefined {
  return args.find((arg, index) => {
    const value = args[index + 1];
    return (
      VALUE_FLAGS.includes(arg) &&
      (value === undefined || value.startsWith("-"))
    );
  });
}

/**
 * Lists the files in a folder that an earlier run wrote: F<n>.json drafts
 * and order.md. Writing over them would mix two runs' drafts in one folder.
 */
export function getLeftoverDraftNames(
  fileNames: readonly string[],
): readonly string[] {
  return fileNames.filter((fileName) => {
    return DRAFT_FILE_NAME_REGEX.test(fileName);
  });
}
