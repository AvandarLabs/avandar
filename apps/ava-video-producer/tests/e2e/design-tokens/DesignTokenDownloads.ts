import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { propEq } from "@avandar/utils";
import { expect } from "@playwright/test";
import type { VideoThemeDocument } from "../../../src/videoTheme/videoTheme.types";

const execFileAsync = promisify(execFile);

type DeliveryCheckResult = {
  themeId: string;
  themeHash: string;
  themeDraft?: true;
  filmFontSignature: string;
  fontInstanceDigests: Array<{
    fontId: string;
    instanceId: string;
    assetSha256: string;
  }>;
};

const DELIVERY_EVAL_SCRIPT = [
  'import { getDeliveryThemeFromFilm } from "./scripts/showcase/getDeliveryThemeFromFilm/getDeliveryThemeFromFilm.ts";',
  'import { ShowcaseFilms } from "./scripts/showcase/ShowcaseFilms/ShowcaseFilms.ts";',
  'import { assertTextFitReport } from "./src/showcase/textFit/assertTextFitReport.ts";',
  'import { getFilmTextFitReport } from "./src/showcase/textFit/getFilmTextFitReport.ts";',
  "const payload = JSON.parse(process.argv[1]);",
  "const film = await ShowcaseFilms.load({ id: payload.id, rawOptions: payload.options });",
  'assertTextFitReport(getFilmTextFitReport({ film, revision: "e2e-font-draft" }));',
  "process.stdout.write(JSON.stringify(getDeliveryThemeFromFilm(film)));",
].join("\n");

const ADMITTED_FONT_ROLES = {
  graphic: {
    heading: {
      family: "$atomic.fontFamily.primary",
      size: "$fontSizes.4xl",
      weight: "$atomic.fontWeight.regular",
      color: "$color.text",
    },
    label: {
      family: "$atomic.fontFamily.primary",
      size: "$fontSizes.xl",
      weight: "$atomic.fontWeight.regular",
      color: "$color.text",
    },
    data: {
      family: "$atomic.fontFamily.primary",
      size: "$fontSizes.3xs",
      weight: "$atomic.fontWeight.regular",
      lineHeight: "$lineHeights.md",
      color: "$color.text",
    },
    choice: {
      family: "$atomic.fontFamily.primary",
      size: "$fontSizes.lg",
      weight: "$atomic.fontWeight.regular",
      color: "$color.text",
    },
  },
  stage: {
    heading: {
      family: "$atomic.fontFamily.primary",
      size: "$headings.sizes.h2.fontSize",
      weight: "$headings.sizes.h2.fontWeight",
      lineHeight: "$headings.sizes.h2.lineHeight",
      letterSpacing: "$atomic.letterSpacing.tight",
      color: "$color.text",
    },
    caption: {
      family: "$atomic.fontFamily.primary",
      size: "$fontSizes.10xl",
      weight: "$atomic.fontWeight.medium",
      lineHeight: "$lineHeights.122",
      color: "$color.scene.foreground",
    },
  },
} as const;

/** Builds an admitted test theme for font-draft E2E verification. */
function _makeAdmittedFontDraftTheme(
  options: Readonly<{ id: string; label: string }>,
): VideoThemeDocument {
  return {
    schemaVersion: 1,
    id: options.id,
    label: options.label,
    extends: "classic",
    other: {
      video: {
        atomic: {
          fontFamily: {
            primary: "inter",
            code: "jetbrainsMono",
            figtreeStudio: "figtreeStudio",
            inter: "inter",
            jetbrainsMono: "jetbrainsMono",
          },
        },
        semantic: { text: ADMITTED_FONT_ROLES },
      },
    },
  };
}

async function _assertAcknowledgedThemeDownload(
  getExportPayload: () => unknown,
): Promise<void> {
  await expect
    .poll(() => {
      return getExportPayload();
    })
    .toMatchObject({
      id: "shared-object-handoff",
      options: {
        theme: {
          id: "classic",
          patch: {
            other: {
              video: {
                atomic: { swatch: { customColorAccent: "#ff00ff" } },
                semantic: {
                  color: { accent: "$atomic.swatch.customColorAccent" },
                },
              },
            },
          },
        },
      },
    });
}

async function _assertDeliveryMatchesAcknowledgedDraft(
  options: Readonly<{
    payload: Readonly<{
      id: string;
      options: Readonly<Record<string, unknown>>;
    }>;
    acknowledgedHash: string;
    acknowledgedFontSignature: string;
  }>,
): Promise<void> {
  const { stdout } = await execFileAsync(
    process.execPath,
    [
      "--import",
      "tsx",
      "--import",
      "./scripts/yaml/registerYaml.ts",
      "--input-type=module",
      "-e",
      DELIVERY_EVAL_SCRIPT,
      JSON.stringify(options.payload),
    ],
    { cwd: process.cwd() },
  );
  const delivery = JSON.parse(stdout) as DeliveryCheckResult;
  expect(delivery.themeDraft).toBe(true);
  expect(delivery.themeHash).toBe(options.acknowledgedHash);
  expect(delivery.filmFontSignature).toBe(options.acknowledgedFontSignature);
  expect(
    delivery.fontInstanceDigests.some(propEq("fontId", "figtreeStudio")),
  ).toBe(true);
}

/** Download assertions and fixtures for acknowledged design token drafts. */
export const DesignTokenDownloads = {
  /** Waits until the export contains the theme acknowledged by the player. */
  assertAcknowledgedTheme: _assertAcknowledgedThemeDownload,
  /** Builds a temporary test theme exposing curated measured fonts. */
  makeAdmittedFontDraftTheme: _makeAdmittedFontDraftTheme,
  /**
   * Verifies server delivery metadata matches the acknowledged browser draft.
   */
  assertDeliveryMatchesAcknowledgedDraft:
    _assertDeliveryMatchesAcknowledgedDraft,
};
