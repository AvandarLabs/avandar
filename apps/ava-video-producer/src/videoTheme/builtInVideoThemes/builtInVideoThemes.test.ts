import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import classicJson from "../../../themes/classic.theme.json";
import {
  CONTINUITY_CATALOG,
  isSceneEntry,
} from "../../continuity/isSceneEntry";
import { DEFAULT_ACCENT, DEFAULT_BACKGROUND } from "../../gallery/palette";
import { DUR, EASE, STAGGER, STAGGER_COLUMN, Motion } from "../../motion";
import { MotionSettings } from "../../motion-components/MotionSettings/MotionSettings";
import { makeEasingFromToken } from "../makeEasingFromToken/makeEasingFromToken";
import { makeResolvedVideoThemeFromLibrary } from "../makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary";
import { BUILT_IN_VIDEO_THEMES } from "../makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import type { EasingValue } from "../videoTheme.types";

const atomic = classicJson.other.video.atomic;

const semantic = classicJson.other.video.semantic;

const SAMPLES = Array.from({ length: 21 }, (_, index) => {
  return index / 20;
});

/** The stock palette every stock preset drew from before it read the theme. */
const STOCK_SWATCHES = {
  ground: "#0b1219",
  surface: "#101e28",
  elevated: "#142632",
  line: "#2a404e",
  muted: "#728794",
  text: "#edf7f4",
  mint: "#9fefca",
  cyan: "#82c8f2",
  orange: "#f0ba83",
};

test("classic's swatches keep the stock palette", () => {
  Object.entries(STOCK_SWATCHES).forEach(([name, color]) => {
    assert.equal(
      atomic.swatch[name as keyof typeof atomic.swatch],
      color,
      name,
    );
  });
});

test("classic's durations equal DUR", () => {
  assert.deepEqual(
    {
      press: atomic.duration["2xs"],
      chip: atomic.duration.xs,
      whip: atomic.duration.sm,
      panel: atomic.duration.md,
      sheet: atomic.duration.lg,
      word: atomic.duration.xl,
      hero: atomic.duration["2xl"],
    },
    { ...DUR },
  );
});

test("classic's curves equal EASE", () => {
  Object.entries(EASE).forEach(([name, curve]) => {
    const easing = makeEasingFromToken(
      atomic.easing[name as keyof typeof atomic.easing] as EasingValue,
    );
    SAMPLES.forEach((progress) => {
      assert.ok(Math.abs(easing(progress) - curve(progress)) < 1e-12, name);
    });
  });
});

test("classic's staggers equal STAGGER and STAGGER_COLUMN", () => {
  assert.equal(atomic.stagger.sm, STAGGER);
  assert.equal(atomic.stagger.xs, STAGGER_COLUMN);
});

test("classic's spring lands exactly like pop's default spring", () => {
  Array.from({ length: DUR.sheet + 1 }, (_, frame) => {
    return frame;
  }).forEach((frame) => {
    assert.equal(
      Motion.pop({
        frame,
        at: 0,
        config: atomic.spring.pop,
        durationInFrames: atomic.duration.lg,
      }),
      Motion.pop({
        frame,
        at: 0,
      }),
    );
  });
});

test("classic's camera presets equal MOTION_PRESETS", () => {
  Object.entries(MotionSettings.MOTION_PRESETS).forEach(([name, preset]) => {
    const key = name as keyof typeof atomic.cameraSpeed;
    assert.equal(atomic.cameraSpeed[key], preset.speed, name);
    assert.equal(atomic.shutter[key], preset.shutterAngle, name);
    assert.equal(
      semantic.camera.presets[key].easing,
      preset.easing === "ease-in-out"
        ? "$atomic.easing.inOut"
        : "$atomic.easing.inOutCubic",
      name,
    );
  });
});

test("classic's blur samples equal the motion settings default", () => {
  assert.equal(
    atomic.samples.md,
    MotionSettings.resolveMotionSettings({}).samples,
  );
});

test("classic's velocity blur equals getVelocityBlur", () => {
  [0, 10, 40, 100].forEach((distance) => {
    assert.ok(
      Math.abs(
        MotionSettings.getVelocityBlur({ distancePerFrame: distance }) -
          Math.min(
            atomic.velocityBlur.max,
            distance * atomic.velocityBlur.factor,
          ),
      ) < 1e-12,
      String(distance),
    );
  });
});

test("classic's accent and ground are the Atlas gallery defaults", () => {
  assert.equal(
    classicJson.colors.primary[classicJson.primaryShade.dark],
    DEFAULT_ACCENT,
  );
  assert.equal(atomic.swatch.ground, DEFAULT_BACKGROUND);
});

test("the built-in library holds classic", () => {
  assert.equal(BUILT_IN_VIDEO_THEMES.get("classic")?.label, "Classic");
});

/** The accent swatch each continuity plan resolves to. */
const AUTHORED_ACCENTS = {
  "qetl-motion": "mint",
  "qetl-to-product": "cyan",
  "product-to-qetl": "orange",
  "qetl-composite": "mint",
  "ontology-motion": "cyan",
  "ontology-to-product": "orange",
  "product-to-ontology": "mint",
  "ontology-composite": "cyan",
  "plugin-ecosystem": "orange",
  "right-sized-data": "mint",
  "shared-object-handoff": "mint",
  "frame-to-interface": "cyan",
  "aperture-detail": "cyan",
  "spatial-continuation": "mint",
  "occlusion-wipe": "orange",
  "graphic-match": "cyan",
  "causal-signal": "cyan",
  "field-grouping": "cyan",
  "focus-handoff": "cyan",
  "teaching-underline": "mint",
  "model-to-workspace": "orange",
  "record-to-relationships": "mint",
  "controls-and-meaning": "cyan",
} as const;

test("every continuity composition keeps its authored accent through classic's overrides", () => {
  Array.from(Object.entries(AUTHORED_ACCENTS)).forEach(([id, swatch]) => {
    const theme = makeResolvedVideoThemeFromLibrary({
      library: BUILT_IN_VIDEO_THEMES,
      themeId: "classic",
      scope: { overrideIds: [id] },
    });
    assert.equal(theme.semantic.color.accent, STOCK_SWATCHES[swatch], id);
  });
});

test("every continuity entry in the Atlas has a classic override", () => {
  assert.deepEqual(
    CONTINUITY_CATALOG.filter((entry) => {
      return !isSceneEntry(entry);
    })
      .map(prop("id"))
      .sort(),
    Object.keys(AUTHORED_ACCENTS).sort(),
  );
});
