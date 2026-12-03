import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { makeVideoThemeLibraryFromDocuments } from "../makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeError } from "../VideoThemeError";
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

test("older snapshots without an expected typography signature resolve legacy font ids", () => {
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

test("a matching expected typography signature resolves without error", () => {
  const expected = VideoThemeSnapshots.toResolvedTheme({
    snapshot: CLASSIC_VIDEO_THEME_SNAPSHOT,
    overrideIds: ["occlusion-wipe"],
  }).typographySignature;
  const resolved = VideoThemeSnapshots.toResolvedTheme({
    snapshot: {
      ...CLASSIC_VIDEO_THEME_SNAPSHOT,
      expectedTypographySignature: expected,
    },
    overrideIds: ["occlusion-wipe"],
  });
  assert.equal(resolved.typographySignature, expected);
});

test("a stale expected typography signature throws a reload diagnostic", () => {
  assert.throws(
    () => {
      return VideoThemeSnapshots.toResolvedTheme({
        snapshot: {
          ...CLASSIC_VIDEO_THEME_SNAPSHOT,
          expectedTypographySignature: "stale-signature-0000",
        },
        overrideIds: ["occlusion-wipe"],
      });
    },
    (error: unknown) => {
      assert.ok(error instanceof VideoThemeError);
      assert.equal(error.issues[0]?.path, "typographySignature");
      assert.match(error.issues[0]?.message ?? "", /reload/i);
      return true;
    },
  );
});

test("adding a font-changing patch clears an inherited expected typography signature", () => {
  const baseSignature = VideoThemeSnapshots.toResolvedTheme({
    snapshot: CLASSIC_VIDEO_THEME_SNAPSHOT,
    overrideIds: [],
  }).typographySignature;
  const patched = VideoThemeSnapshots.addPatches({
    snapshot: {
      ...CLASSIC_VIDEO_THEME_SNAPSHOT,
      expectedTypographySignature: baseSignature,
    },
    patches: [
      {
        other: {
          video: {
            semantic: {
              text: {
                stage: {
                  heading: { family: "figtreeStudio", weight: 700 },
                },
              },
            },
          },
        },
      },
    ],
  });
  const resolved = VideoThemeSnapshots.toResolvedTheme({
    snapshot: patched,
    overrideIds: [],
  });
  assert.equal(resolved.semantic.text.stage.heading.fontId, "figtreeStudio");
  assert.notEqual(resolved.typographySignature, baseSignature);
});

test("addPatches enforces an explicit replacement expected typography signature", () => {
  const patched = VideoThemeSnapshots.addPatches({
    snapshot: CLASSIC_VIDEO_THEME_SNAPSHOT,
    patches: [RED_GROUND],
    expectedTypographySignature: "stale-replacement-0000",
  });
  assert.throws(
    () => {
      return VideoThemeSnapshots.toResolvedTheme({
        snapshot: patched,
        overrideIds: [],
      });
    },
    (error: unknown) => {
      assert.ok(error instanceof VideoThemeError);
      assert.equal(error.issues[0]?.path, "typographySignature");
      assert.match(error.issues[0]?.message ?? "", /reload/i);
      return true;
    },
  );
});
