import assert from "node:assert/strict";

/**
 * Asserts that a built showcase page loads at least one script and one
 * stylesheet. The compositions page only redirects, so it needs neither. Use
 * it in a test that builds or serves the showcase site.
 */
export function assertPageLoadsBuiltAssets({
  page,
  assets,
}: Readonly<{
  /** The page's name, such as `motion` for `motion.html`. */
  page: string;
  /** The paths of the scripts and stylesheets the page loads. */
  assets: readonly string[];
}>): void {
  if (page !== "compositions") {
    [".js", ".css"].forEach((extension) => {
      assert.ok(
        assets.some((asset) => {
          return asset.endsWith(extension);
        }),
        `${page}.html loads no built ${extension} file`,
      );
    });
  }
}
