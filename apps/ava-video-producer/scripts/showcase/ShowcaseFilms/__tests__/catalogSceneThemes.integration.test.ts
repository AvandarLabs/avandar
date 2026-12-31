import assert from "node:assert/strict";
import test from "node:test";
import {
  CONTINUITY_CATALOG,
  isSceneEntry,
} from "../../../../src/continuity/isSceneEntry";
import { FilmThemeMessages } from "../../../../src/showcase/FilmThemeMessages/FilmThemeMessages";
import {
  ATLAS_PRESET_THEME_IDS,
  BUILT_IN_VIDEO_THEMES,
} from "../../../../src/videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import {
  EMPTY_THEME_DRAFT,
  ThemeDrafts,
} from "../../../../src/videoThemeEditor/ThemeDrafts/ThemeDrafts";
import { getDeliveryThemeFromFilm } from "../../getDeliveryThemeFromFilm/getDeliveryThemeFromFilm";
import { ShowcaseFilms } from "../ShowcaseFilms";

test("all catalog scene snapshots agree with their delivery and preserve authored shots", async () => {
  const scenes = CONTINUITY_CATALOG.filter(isSceneEntry);
  assert.equal(scenes.length, 13);
  assert.equal(ATLAS_PRESET_THEME_IDS.length, 5);
  for (const { id } of scenes) {
    const original = await ShowcaseFilms.load({ id });
    assert.equal(original.theme?.themeId, "classic");
    for (const themeId of ATLAS_PRESET_THEME_IDS) {
      const target = {
        library: BUILT_IN_VIDEO_THEMES,
        themeId,
        itemId: id,
        draft: EMPTY_THEME_DRAFT,
      };
      const theme = ThemeDrafts.toExportTheme(target);
      const film = await ShowcaseFilms.load({
        id,
        rawOptions: { captions: true, theme },
      });
      const delivery = getDeliveryThemeFromFilm(film);
      const { message } = FilmThemeMessages.makeAcknowledgementFromTheme({
        id,
        value: ThemeDrafts.toSnapshot(target),
        requestKey: id,
      });
      assert.equal(message.type, "film-theme");
      assert.equal(message.hash, delivery.themeHash);
      assert.equal(delivery.themeId, themeId);
      assert.equal(film.frames, original.frames);
      assert.deepEqual(film.plan?.shots, original.plan?.shots);
    }
  }
});

test("a scene's unsaved patch reaches both preview and delivery", async () => {
  const id = "brand-lockup";
  const target = {
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "avandar-daylight",
    itemId: id,
    draft: {
      patch: {
        other: { video: { atomic: { swatch: { ground: "#123456" } } } },
      },
      overrides: {},
    },
  };
  const { message, snapshot } = FilmThemeMessages.makeAcknowledgementFromTheme({
    id,
    value: ThemeDrafts.toSnapshot(target),
    requestKey: "edited",
  });
  const film = await ShowcaseFilms.load({
    id,
    rawOptions: { theme: ThemeDrafts.toExportTheme(target) },
  });
  const delivery = getDeliveryThemeFromFilm(film);
  assert.equal(message.type, "film-theme");
  const previewTheme = VideoThemeSnapshots.toResolvedTheme({
    snapshot,
    overrideIds: [id],
  });
  const deliveryTheme = VideoThemeSnapshots.toResolvedTheme({
    snapshot: film.theme,
    overrideIds: [id],
  });
  assert.equal(previewTheme.atomic.swatch.ground, "#123456");
  assert.equal(deliveryTheme.atomic.swatch.ground, "#123456");
  assert.equal(message.hash, delivery.themeHash);
  assert.equal(delivery.themeDraft, true);
});
