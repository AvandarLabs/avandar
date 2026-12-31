import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { makeResolvedVideoThemeFromLibrary } from "../makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary";
import {
  BUILT_IN_VIDEO_THEMES,
  makeVideoThemeLibraryFromDocuments,
} from "../makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import {
  CLASSIC_VIDEO_THEME_SNAPSHOT,
  VideoThemeSnapshots,
} from "./VideoThemeSnapshots";
import type { VideoThemeDocument } from "../videoTheme.types";

const WARM: VideoThemeDocument = {
  schemaVersion: 1,
  id: "warm",
  label: "Warm",
  extends: "avandar",
  other: { video: { atomic: { swatch: { ground: "#201510" } } } },
  overrides: {
    "shared-object-handoff": {
      other: { video: { atomic: { swatch: { ground: "#111111" } } } },
    },
  },
};

const RED_GROUND = {
  other: { video: { atomic: { swatch: { ground: "#330000" } } } },
};

const ATLAS_THEMES = [
  ["avandar-daylight", "metric-counter"],
  ["avandar-night", "data-pipeline"],
  ["folio", "source-merge"],
  ["soundings", "schema-mapping"],
  ["meridian", "metric-counter"],
] as const;

ATLAS_THEMES.forEach(([themeId, preset]) => {
  test(`Atlas presets: ${themeId} snapshots omit bundled documents and retain scoped values`, () => {
    assert.ok(BUILT_IN_VIDEO_THEMES.has(themeId));
    const library = BUILT_IN_VIDEO_THEMES;
    const snapshot = VideoThemeSnapshots.fromLibrary({ library, themeId });
    assert.deepEqual(snapshot.documents, []);
    assert.deepEqual(
      VideoThemeSnapshots.toResolvedTheme({
        snapshot: JSON.parse(JSON.stringify(snapshot)),
        overrideIds: [preset],
      }),
      makeResolvedVideoThemeFromLibrary({
        library,
        themeId,
        scope: { overrideIds: [preset] },
      }),
    );
  });

  test(`Atlas presets: a custom child of ${themeId} keeps inherited settings without parent overrides`, () => {
    assert.ok(BUILT_IN_VIDEO_THEMES.has(themeId));
    const child = {
      schemaVersion: 1,
      id: `${themeId}-child`,
      label: "Child",
      extends: themeId,
    } as const;
    const library = makeVideoThemeLibraryFromDocuments([child]);
    const snapshot = VideoThemeSnapshots.fromLibrary({
      library,
      themeId: child.id,
    });
    assert.deepEqual(snapshot.documents, [child]);
    const inherited = makeResolvedVideoThemeFromLibrary({ library, themeId });
    const resolved = VideoThemeSnapshots.toResolvedTheme({
      snapshot,
      overrideIds: [preset],
    });
    assert.deepEqual(resolved.semantic, inherited.semantic);
    assert.deepEqual(resolved.components, inherited.components);
  });
});

ATLAS_THEMES.map(([themeId]) => {
  return themeId;
}).forEach((themeId) => {
  test(`Atlas presets: embedded authored ${themeId} values survive protection and re-snapshot transport`, () => {
    const authored = {
      ...WARM,
      id: themeId,
      label: "Authored theme",
      extends: "classic",
    };
    const child = {
      schemaVersion: 1,
      id: "authored-child",
      label: "Authored child",
      extends: themeId,
    } as const;
    [themeId, child.id].forEach((selectedId) => {
      const snapshot = {
        themeId: selectedId,
        documents: selectedId === child.id ? [authored, child] : [authored],
        patches: [],
      };
      const restored = VideoThemeSnapshots.toSource({
        snapshot,
        overrideIds: ["shared-object-handoff"],
      });
      const resolved = VideoThemeSnapshots.toResolvedTheme({
        snapshot,
        overrideIds: ["shared-object-handoff"],
      });
      assert.equal(
        resolved.semantic.color.ground,
        selectedId === themeId ? "#111111" : "#201510",
      );
      const resnapshot = VideoThemeSnapshots.fromLibrary(restored);
      assert.deepEqual(resnapshot.documents, snapshot.documents);
      assert.deepEqual(
        VideoThemeSnapshots.toResolvedTheme({
          snapshot: JSON.parse(JSON.stringify(resnapshot)),
          overrideIds: ["shared-object-handoff"],
        }),
        resolved,
      );
    });
  });
});

["classic", "avandar", "starter", "figtree-studio", "inter-studio"].forEach(
  (themeId) => {
    test(`Atlas presets: legacy ${themeId} embedded documents resolve canonically and are omitted`, () => {
      const authored = { ...WARM, id: themeId, extends: "classic" };
      const child = {
        schemaVersion: 1,
        id: "legacy-child",
        label: "Child",
        extends: themeId,
      } as const;
      [themeId, child.id].forEach((selectedId) => {
        const snapshot = {
          themeId: selectedId,
          documents: [authored, ...(selectedId === child.id ? [child] : [])],
          patches: [],
        };
        const source = VideoThemeSnapshots.toSource({
          snapshot,
          overrideIds: [],
        });
        assert.equal(
          source.library.get(themeId),
          BUILT_IN_VIDEO_THEMES.get(themeId),
        );
        assert.deepEqual(
          VideoThemeSnapshots.fromLibrary(source).documents,
          selectedId === child.id ? [child] : [],
        );
      });
    });
  },
);

["classic", "folio"].forEach((themeId) => {
  test(`canonical embedded ${themeId} stays omitted directly and when inherited`, () => {
    const canonical = BUILT_IN_VIDEO_THEMES.get(themeId);
    assert.ok(canonical);
    const child = {
      schemaVersion: 1,
      id: "canonical-child",
      label: "Child",
      extends: themeId,
    } as const;
    [themeId, child.id].forEach((selectedId) => {
      const snapshot = {
        themeId: selectedId,
        documents: [canonical, ...(selectedId === child.id ? [child] : [])],
        patches: [],
      };
      const source = VideoThemeSnapshots.toSource({
        snapshot,
        overrideIds: [],
      });
      assert.deepEqual(
        VideoThemeSnapshots.fromLibrary(source).documents,
        selectedId === child.id ? [child] : [],
      );
    });
  });
});

test("an undefined snapshot means classic", () => {
  const theme = VideoThemeSnapshots.toResolvedTheme({
    snapshot: undefined,
    overrideIds: [],
  });
  assert.equal(theme.id, "classic");
});

test("a snapshot keeps the theme and the custom themes it extends, without built-ins", () => {
  const snapshot = VideoThemeSnapshots.fromLibrary({
    library: makeVideoThemeLibraryFromDocuments([WARM]),
    themeId: "warm",
  });
  assert.deepEqual(snapshot.documents.map(prop("id")), ["warm"]);
});

test("a snapshot resolves the item override before its patches", () => {
  const snapshot = VideoThemeSnapshots.addPatches({
    snapshot: VideoThemeSnapshots.fromLibrary({
      library: makeVideoThemeLibraryFromDocuments([WARM]),
      themeId: "warm",
    }),
    patches: [RED_GROUND],
  });
  assert.equal(
    VideoThemeSnapshots.toResolvedTheme({
      snapshot,
      overrideIds: ["shared-object-handoff"],
    }).semantic.color.ground,
    "#330000",
  );
});

test("the same snapshot and overrides give the same source object", () => {
  assert.equal(
    VideoThemeSnapshots.toSource({
      snapshot: CLASSIC_VIDEO_THEME_SNAPSHOT,
      overrideIds: ["occlusion-wipe"],
    }),
    VideoThemeSnapshots.toSource({
      snapshot: CLASSIC_VIDEO_THEME_SNAPSHOT,
      overrideIds: ["occlusion-wipe"],
    }),
  );
});

test("adding no patches returns the same snapshot", () => {
  assert.equal(
    VideoThemeSnapshots.addPatches({
      snapshot: CLASSIC_VIDEO_THEME_SNAPSHOT,
      patches: [],
    }),
    CLASSIC_VIDEO_THEME_SNAPSHOT,
  );
});

test("an avandar snapshot with no documents or patches resolves the legacy figtree and arial font ids", () => {
  const legacySnapshot = {
    themeId: "avandar",
    documents: [],
    patches: [],
  };
  const resolved = VideoThemeSnapshots.toResolvedTheme({
    snapshot: legacySnapshot,
    overrideIds: [],
  });
  assert.equal(resolved.semantic.text.stage.heading.fontId, "figtree");
  assert.equal(resolved.semantic.text.graphic.data.fontId, "arial");
  assert.ok(resolved.typographySignature.length > 0);
});
