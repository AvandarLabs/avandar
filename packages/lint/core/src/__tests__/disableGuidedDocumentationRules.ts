type Rules = Record<string, unknown>;

/**
 * Keeps safe-fixer fixtures focused on mutations. Fixture declarations can
 * lack documentation, while separate proof fixtures check the root rules.
 */
export function disableGuidedDocumentationRules(
  config: Readonly<{
    rules?: Rules;
    overrides?: ReadonlyArray<{ rules?: Rules }>;
  }>,
): void {
  [config, ...(config.overrides ?? [])].forEach(({ rules }) => {
    if (rules) {
      delete rules["avandar/public-documentation"];
      delete rules["avandar/export-key-documentation"];
    }
  });
}
