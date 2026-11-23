/** Offline font maintenance commands. Rendering never downloads font inputs. */
export const FONT_COMMANDS = {
  "fonts:test": {
    purpose: "Verify reproducible font generation with real TrueType fixtures.",
    synopsis: "",
    details: [
      "No command-specific arguments or options.",
      "Requires the pinned CPython 3.13.13 environment. See docs/font-system/font-assets.md for fresh-checkout bootstrap.",
      "Runs all generation integration checks serially; no conditional skips.",
    ],
    examples: ["pnpm fonts:test", "pnpm fonts:test --help"],
    command:
      "node --import tsx scripts/requireLicense.ts && node --import tsx --test --test-concurrency=1 tests/font-generation/generateFontAssets.integration.test.ts",
  },
  ...Object.fromEntries(
    ["generate", "verify"].map((action) => [
      `fonts:${action}`,
      {
        purpose:
          action === "generate"
            ? "Generate curated local WOFF2 assets and their exact metric records."
            : "Verify curated asset and metric bytes without updating committed files.",
        synopsis: "[--source-dir <directory>] [--python <executable>]",
        details: [
          "--source-dir: directory of pinned original fonts/licenses. Default: scripts/fonts/.inputs.",
          "--python: CPython 3.13.13 environment with requirements.lock installed. Default: scripts/fonts/.venv/bin/python.",
          "No downloads occur. See docs/font-system/font-assets.md for exact input setup.",
          "The Remotion license is required before input reads or generation.",
        ],
        examples: [
          `pnpm fonts:${action}`,
          `pnpm fonts:${action} --source-dir scripts/fonts/.inputs --python scripts/fonts/.venv/bin/python`,
        ],
        command: `node --import tsx scripts/fonts/generateFontAssetsCli/generateFontAssetsCli.ts ${action}`,
      },
    ]),
  ),
};
