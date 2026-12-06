/**
 * Theme documents, scoped precedence, snapshots, and admitted curated
 * families.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromLibrary } from "../../../../videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary";
import { makeVideoThemeLibraryFromDocuments } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import {
  VIDEO_FONT_IDS,
  VIDEO_FONT_SCHEMA_IDS,
  VideoFonts,
} from "../../../../videoTheme/videoFontRegistry/VideoFonts";
import { VideoThemeError } from "../../../../videoTheme/VideoThemeError";
import { VideoThemeSchemas } from "../../../../videoTheme/VideoThemeSchemas/VideoThemeSchemas";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import {
  CLASSIC,
  makeMeasuredDocument,
} from "./getTextStyleFromTypeStyle.fixtures";

test("theme schema, scoped precedence and snapshot round trips retain curated role identity", () => {
  const serializedDocument = JSON.stringify(makeMeasuredDocument());
  const document = VideoThemeSchemas.parseVideoThemeDocument(
    JSON.parse(serializedDocument),
  );
  const library = makeVideoThemeLibraryFromDocuments([document]);
  const snapshot = VideoThemeSnapshots.fromLibrary({
    library,
    themeId: document.id,
  });
  const serializedSnapshot = JSON.stringify(snapshot);
  const ordinary = VideoThemeSnapshots.toResolvedTheme({
    snapshot: JSON.parse(serializedSnapshot),
    overrideIds: [],
  });
  const scoped = VideoThemeSnapshots.toResolvedTheme({
    snapshot,
    overrideIds: ["scoped"],
  });
  assert.equal(ordinary.semantic.text.graphic.label.fontId, "figtreeStudio");
  assert.equal(scoped.semantic.text.graphic.label.fontId, "jetbrainsMono");
  assert.deepEqual(
    scoped.semantic.text.stage.heading,
    ordinary.semantic.text.stage.heading,
  );
  assert.equal(scoped.atomic.fontFamily.primary, "figtreeStudio");
  assert.equal(
    VideoFonts.getVideoFontIdFromStack(
      ordinary.semantic.text.graphic.label.fontFamily,
    ),
    "figtreeStudio",
  );
});

test("a 650 theme request fails at its role path with supported weight guidance", () => {
  assert.throws(
    () => {
      return makeResolvedVideoThemeFromLibrary({
        library: makeVideoThemeLibraryFromDocuments([
          makeMeasuredDocument(650),
        ]),
        themeId: "measured-test",
      });
    },
    (error) => {
      assert.ok(error instanceof VideoThemeError);
      assert.ok(
        error.issues.some(({ path, message }) => {
          return (
            path === "text.graphic.label" && /400.*500.*600.*700/.test(message)
          );
        }),
      );
      return true;
    },
  );
});

test("a scoped primary atom changes linked roles while explicit code overrides win", () => {
  const document = makeMeasuredDocument();
  const library = makeVideoThemeLibraryFromDocuments([document]);
  const theme = makeResolvedVideoThemeFromLibrary({
    library,
    themeId: document.id,
    scope: {
      overrideIds: ["scoped"],
      patches: [
        {
          other: {
            video: {
              atomic: { fontFamily: { primary: "inter" } },
              semantic: {
                text: {
                  graphic: {
                    heading: {
                      family: "$atomic.fontFamily.primary",
                      size: "$fontSizes.md",
                      color: "$color.text",
                      weight: "$atomic.fontWeight.custom",
                    },
                  },
                },
              },
            },
          },
        },
      ],
    },
  });
  assert.equal(theme.semantic.text.graphic.heading.fontId, "inter");
  assert.equal(theme.semantic.text.graphic.label.fontId, "jetbrainsMono");
  assert.deepEqual(
    theme.semantic.text.stage.heading,
    CLASSIC.semantic.text.stage.heading,
  );
});

test("schemas and admitted picker include the three curated studio families", () => {
  assert.deepEqual(VIDEO_FONT_IDS, [
    "figtree",
    "arial",
    "courier",
    "systemMono",
    "figtreeStudio",
    "inter",
    "jetbrainsMono",
  ]);
  assert.deepEqual(VIDEO_FONT_SCHEMA_IDS, VIDEO_FONT_IDS);
  const schema = JSON.stringify(VideoThemeSchemas.makeJsonSchema());
  ["figtreeStudio", "inter", "jetbrainsMono"].forEach((fontId) => {
    assert.ok(schema.includes(`"${fontId}"`));
  });
});
