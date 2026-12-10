import assert from "node:assert/strict";
import test from "node:test";
import { omit } from "@avandar/utils";
import { ZodError } from "zod";
import classicTheme from "../../../themes/classic.theme.json";
import { TokenCatalog } from "../tokenCatalog/TokenCatalog/TokenCatalog";
import {
  VideoThemeSchemas,
  videoThemeDocumentSchema,
} from "./VideoThemeSchemas";

const BODY_ISSUE_PATH = "other.video.semantic.text.graphic.body";

function _sparse(video: object): {
  schemaVersion: number;
  id: string;
  label: string;
  extends: string;
  other: { video: object };
} {
  return {
    schemaVersion: 1,
    id: "warm",
    label: "Warm",
    extends: "classic",
    other: { video },
  };
}

test("the classic theme defines every token and passes", () => {
  assert.equal(
    VideoThemeSchemas.parseVideoThemeDocument(classicTheme).id,
    "classic",
  );
});

test("a theme that extends another may be sparse", () => {
  assert.equal(
    VideoThemeSchemas.parseVideoThemeDocument(
      _sparse({ atomic: { swatch: { ground: "#201510" } } }),
    ).id,
    "warm",
  );
});

test("a theme without extends must define every token", () => {
  const sparse = {
    schemaVersion: 1,
    id: "warm",
    label: "Warm",
    other: { video: { atomic: { swatch: { ground: "#201510" } } } },
  };
  assert.throws(() => {
    return VideoThemeSchemas.parseVideoThemeDocument(sparse);
  }, /colors/);
});

test("a semantic token rejects a literal value", () => {
  assert.throws(() => {
    return VideoThemeSchemas.parseVideoThemeDocument(
      _sparse({ semantic: { color: { accent: "#ff0000" } } }),
    );
  }, /accent/);
});

test("an atomic token rejects a reference", () => {
  assert.throws(() => {
    return VideoThemeSchemas.parseVideoThemeDocument(
      _sparse({ atomic: { swatch: { ground: "$color.text" } } }),
    );
  }, /ground/);
});

test("a tempo below the slowest allowed is rejected", () => {
  assert.throws(
    () => {
      return VideoThemeSchemas.parseVideoThemeDocument(
        _sparse({ atomic: { tempo: { md: 0.75 } } }),
      );
    },
    (error: { issues?: ReadonlyArray<{ path: readonly PropertyKey[] }> }) => {
      return (
        error.issues?.some((issue) => {
          return issue.path.join(".") === "other.video.atomic.tempo.md";
        }) ?? false
      );
    },
  );
});

test("the slowest allowed tempo is accepted", () => {
  assert.equal(
    VideoThemeSchemas.parseVideoThemeDocument(
      _sparse({ atomic: { tempo: { md: 0.8 } } }),
    ).id,
    "warm",
  );
});

test("a component token accepts a literal one-off", () => {
  const document = {
    schemaVersion: 1,
    id: "thick",
    label: "Thick",
    extends: "classic",
    components: { ProgressBar: { defaultProps: { height: 6 } } },
  };
  assert.equal(VideoThemeSchemas.parseVideoThemeDocument(document).id, "thick");
});

test("an unknown token is rejected", () => {
  assert.throws(() => {
    return VideoThemeSchemas.parseVideoThemeDocument(
      _sparse({ semantic: { color: { sparkle: "$color.accent" } } }),
    );
  }, /sparkle/);
});

test("a font stack must belong to a registered font", () => {
  assert.throws(() => {
    return VideoThemeSchemas.parseVideoThemeDocument({
      schemaVersion: 1,
      id: "comic",
      label: "Comic",
      extends: "classic",
      fontFamily: "Comic Sans MS, cursive",
    });
  });
});

test("theme ids are slugs", () => {
  assert.throws(() => {
    return VideoThemeSchemas.parseVideoThemeDocument({
      ..._sparse({}),
      id: "My Theme",
    });
  });
});

test("the JSON Schema carries every token's description", () => {
  const schema = JSON.stringify(VideoThemeSchemas.makeJsonSchema());
  TokenCatalog.listTokenDefinitions().forEach(({ path, definition }) => {
    assert.ok(schema.includes(JSON.stringify(definition.description)), path);
  });
});

test("a theme that extends another may state one field of a text role", () => {
  const document = _sparse({
    semantic: {
      text: { graphic: { body: { lineHeight: "$lineHeights.lg" } } },
    },
  });
  assert.deepEqual(
    VideoThemeSchemas.parseVideoThemeDocument(document),
    document,
  );
});

test("an item override may state one field of a text role", () => {
  const document = {
    ..._sparse({}),
    overrides: {
      "word-reveal": {
        other: {
          video: {
            semantic: {
              text: {
                graphic: {
                  title: { letterSpacing: "$atomic.letterSpacing.slight" },
                },
              },
            },
          },
        },
      },
    },
  };
  assert.deepEqual(
    VideoThemeSchemas.parseVideoThemeDocument(document),
    document,
  );
});

test("a theme that extends another may state one field of a camera preset", () => {
  const document = _sparse({
    semantic: {
      camera: { presets: { brisk: { speed: "$atomic.cameraSpeed.whip" } } },
    },
  });
  assert.deepEqual(
    VideoThemeSchemas.parseVideoThemeDocument(document),
    document,
  );
});

function _makeClassicWithOneFieldBody(): Record<string, unknown> {
  const classic = omit(classicTheme, ["overrides"]);
  const { semantic } = classic.other.video;
  return {
    ...classic,
    other: {
      ...classic.other,
      video: {
        ...classic.other.video,
        semantic: {
          ...semantic,
          text: {
            ...semantic.text,
            graphic: {
              ...semantic.text.graphic,
              body: { family: "$atomic.fontFamily.arial" },
            },
          },
        },
      },
    },
  };
}

function _getIssuePathsFromParse(value: unknown): string[] {
  try {
    VideoThemeSchemas.parseVideoThemeDocument(value);
  } catch (error) {
    if (error instanceof ZodError) {
      return error.issues.map((issue) => {
        return issue.path.join(".");
      });
    }
    throw error;
  }
  return [];
}

test("a theme without extends still needs every required field of a text role", () => {
  assert.deepEqual(_getIssuePathsFromParse(_makeClassicWithOneFieldBody()), [
    BODY_ISSUE_PATH,
  ]);
});

test("the composed document schema refuses a theme without extends whose text role lacks a required field", () => {
  const result = videoThemeDocumentSchema.safeParse(
    _makeClassicWithOneFieldBody(),
  );
  assert.deepEqual(
    result.error?.issues.map((issue) => {
      return issue.path.join(".");
    }),
    [BODY_ISSUE_PATH],
  );
});
