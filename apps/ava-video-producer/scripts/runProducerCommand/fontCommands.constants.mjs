/** Offline font maintenance commands. Rendering never downloads font inputs. */
export const FONT_COMMANDS = {
  "fonts:oracle": {
    purpose: "Certify local font geometry against the pinned reference Chrome.",
    synopsis: "[--test-name-pattern <regex>]",
    details: [
      "Requires macOS arm64, Chrome Headless Shell 149.0.7790.0 and its pinned SHA-256.",
      "--test-name-pattern: Node test-name regular expression. Default: all oracle cases.",
      "Runs serially with the Remotion license guard. Never downloads or conditionally skips the reference gate.",
      "See docs/font-system/font-assets.md for the exact browser provisioning command.",
    ],
    examples: [
      "pnpm fonts:oracle",
      "pnpm fonts:oracle --test-name-pattern 'rejects a wrong|rejects substituted'",
    ],
    command:
      "node --import tsx scripts/fonts/runFontOracleCommand/runFontOracleCommand.ts",
  },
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
