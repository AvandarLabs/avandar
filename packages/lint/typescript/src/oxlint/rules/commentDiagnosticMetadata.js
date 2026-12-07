import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";

/** Repair guide for declaration, member and file-header diagnostics. */
export const PUBLIC_DOCUMENTATION_PATH =
  "packages/lint/docs/rules/public-documentation.md";

/** Builds metadata for a guided comment rule with a package-owned guide. */
export function getCommentDiagnosticMetadata({ ruleId, rulePagePath }) {
  return {
    ...getRuleMetadataFromIdentity({
      ruleId,
      documentationPath: `https://github.com/AvandarLabs/avandar/blob/develop/${rulePagePath}`,
    }),
    type: "problem",
    schema: [],
  };
}
