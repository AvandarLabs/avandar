/**
 * Client-to-server parity integration tests verifying stock motion preview
 * `themeHash` and `filmFontSignature` match `ShowcaseFilms.load` and
 * `getDeliveryThemeFromFilm` identically for both `classic` and saved custom
 * themes with per-preset overrides.
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { getStockPreviewFitIdentityFromSnapshot } from "../../../src/gallery/MotionGallery/PreviewDialog/getStockPreviewFitIdentityFromSnapshot";
import { stockContracts } from "../../../src/stock/registry/stockContracts";
import { makeVideoThemeLibraryFromDocuments } from "../../../src/videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import {
  EMPTY_THEME_DRAFT,
  ThemeDrafts,
} from "../../../src/videoThemeEditor/ThemeDrafts/ThemeDrafts";
import { getDeliveryThemeFromFilm } from "../getDeliveryThemeFromFilm/getDeliveryThemeFromFilm";
import { appRoot, ShowcaseFilms } from "../ShowcaseFilms/ShowcaseFilms";
import type { StockRequest } from "../../../src/stock/contracts/StockContract.types";
import type { VideoThemeDocument } from "../../../src/videoTheme/videoTheme.types";

const DECISION_FORK_REQUEST: StockRequest = {
  preset: "decision-fork",
  schemaVersion: 1,
  input: stockContracts["decision-fork"].defaultInput,
};

test("stock preview identity matches server delivery for classic preset", async () => {
  const library = makeVideoThemeLibraryFromDocuments([]);
  const snapshot = ThemeDrafts.toSnapshot({
    library,
    themeId: "classic",
    draft: EMPTY_THEME_DRAFT,
    itemId: "decision-fork",
  });
  const browserIdentity = getStockPreviewFitIdentityFromSnapshot({
    presetId: "decision-fork",
    request: DECISION_FORK_REQUEST,
    snapshot,
  });
  const film = await ShowcaseFilms.load({ id: "stock-decision-fork" });
  const delivery = getDeliveryThemeFromFilm(film);
  assert.equal(browserIdentity.themeHash, delivery.themeHash);
  assert.equal(
    browserIdentity.dependencies.filmFontSignature,
    delivery.filmFontSignature,
  );
});

function _makeOverrideThemeDocument(id: string): VideoThemeDocument {
  return {
    schemaVersion: 1,
    id,
    label: "Stock Parity Test",
    extends: "classic",
    other: {
      video: {
        atomic: { fontFamily: { primary: "figtreeStudio" } },
      },
    },
    overrides: {
      "decision-fork": {
        other: {
          video: {
            semantic: {
              text: {
                graphic: {
                  choice: {
                    family: "$atomic.fontFamily.primary",
                    size: "$fontSizes.lg",
                    weight: "$atomic.fontWeight.regular",
                    color: "$color.text",
                  },
                },
              },
            },
          },
        },
      },
    },
  };
}

test("stock preview identity matches server delivery for saved custom theme with per-preset override", async () => {
  const customId = `test-stock-parity-${Date.now()}`;
  // A private copy of themes/: other test files list and fingerprint the real
  // folder while this one runs.
  const themesDirectory = await fs.mkdtemp(
    path.join(os.tmpdir(), "stock-parity-themes-"),
  );
  try {
    await fs.cp(path.join(appRoot, "themes"), themesDirectory, {
      recursive: true,
    });
    const document = _makeOverrideThemeDocument(customId);
    await fs.writeFile(
      path.join(themesDirectory, `${customId}.theme.json`),
      `${JSON.stringify(document, null, 2)}\n`,
    );
    const library = makeVideoThemeLibraryFromDocuments([document]);
    const snapshot = ThemeDrafts.toSnapshot({
      library,
      themeId: customId,
      draft: EMPTY_THEME_DRAFT,
      itemId: "decision-fork",
    });
    const browserIdentity = getStockPreviewFitIdentityFromSnapshot({
      presetId: "decision-fork",
      request: DECISION_FORK_REQUEST,
      snapshot,
    });
    const film = await ShowcaseFilms.load({
      id: "stock-decision-fork",
      rawOptions: { theme: { id: customId } },
      themesDirectory,
    });
    const delivery = getDeliveryThemeFromFilm(film);
    assert.equal(browserIdentity.themeHash, delivery.themeHash);
    assert.equal(
      browserIdentity.dependencies.filmFontSignature,
      delivery.filmFontSignature,
    );
  } finally {
    await fs.rm(themesDirectory, { recursive: true, force: true });
  }
});
