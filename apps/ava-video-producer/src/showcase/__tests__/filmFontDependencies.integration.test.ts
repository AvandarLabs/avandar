import assert from "node:assert/strict";
import test from "node:test";
/**
 * Integration tests covering hidden `classic-validation` slots, composite raw
 * stock slot provenance, and nested continuity beat stock/diagram scopes.
 */
import { prop, propEq } from "@avandar/utils";
import { stockContracts } from "../../stock/registry/stockContracts";
import { getRenderedTextFitReport } from "../../stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { collectFontDependenciesFromSlots } from "../fontDependencies/filmFontDependencyHelpers";
import { getFontDependenciesFromFilm } from "../fontDependencies/getFontDependenciesFromFilm/getFontDependenciesFromFilm";
import {
  makeContinuityNestedFilm,
  makeDerivedWeightTheme,
  makeHelperFilm,
  makeIntegrationSnapshot,
  makeIntegrationStockFilm,
  makeMotionLabFilm,
  makeThemePatch,
} from "./filmFontDependencies.fixtures";
import type { SingleLineTextSlot } from "../../stock/contracts/stockTextLayout/stockTextLayout.types";
import type { Film } from "../showcase.types";

function _makeClusterTheme(
  options: Readonly<{ body: string; data: string }>,
): NonNullable<Film["theme"]> {
  return makeIntegrationSnapshot({
    "map-cluster-unfold": makeThemePatch({
      fontFamily: { primary: options.body, code: options.data },
      graphic: {
        body: {
          family: "$atomic.fontFamily.primary",
          weight: "$atomic.fontWeight.regular",
        },
        data: {
          family: "$atomic.fontFamily.code",
          weight: "$atomic.fontWeight.bold",
        },
      },
    }),
  });
}

test("hidden classic-validation legend slots never contribute bindings or assets", () => {
  const hiddenInput = {
    ...stockContracts["dot-matrix"].defaultInput,
    showLegend: false,
  };
  const classicDeps = getFontDependenciesFromFilm(
    makeIntegrationStockFilm({ preset: "dot-matrix", input: hiddenInput }),
  );
  const studioTheme = VideoThemeSnapshots.toResolvedTheme({
    snapshot: makeIntegrationSnapshot(),
    overrideIds: [],
  });
  const syntheticHidden: SingleLineTextSlot = {
    item: "dot-matrix",
    slotId: "groups.0.label",
    fieldPath: ["groups", 0, "label"],
    tokenPath: "text.graphic.caption",
    purpose: "classic-validation",
    policy: "single-line",
    text: "Hidden",
    role: studioTheme.semantic.text.graphic.figure,
    fontSize: 17,
    x: 0,
    y: 0,
    width: 120,
  };
  assert.equal(
    classicDeps.bindings.some((binding) => {
      return (
        binding.rolePath === "text.graphic.caption" ||
        Boolean(binding.slotId?.startsWith("groups."))
      );
    }),
    false,
  );
  assert.deepEqual(classicDeps.assets, []);
  assert.deepEqual(
    collectFontDependenciesFromSlots({
      slots: [syntheticHidden],
      scopePath: "stock:dot-matrix",
      overrideIds: ["dot-matrix"],
    }),
    { bindings: [], assets: [] },
  );
});

test("swapping Map Cluster Unfold font bindings preserves the face signature and changes the theme hash", () => {
  const preset = "map-cluster-unfold";
  const theme = _makeClusterTheme({ body: "figtreeStudio", data: "inter" });
  const swappedTheme = _makeClusterTheme({
    body: "inter",
    data: "figtreeStudio",
  });
  const deps = getFontDependenciesFromFilm(
    makeIntegrationStockFilm({ preset, theme }),
  );
  const swapped = getFontDependenciesFromFilm(
    makeIntegrationStockFilm({ preset, theme: swappedTheme }),
  );
  const { layouts } = getRenderedTextFitReport({
    request: { preset },
    theme,
    frames: [40],
  });
  const idSlot = layouts["points.0.id"]?.slot;
  const badgeSlot = layouts["locations.source.0"]?.slot;
  assert.deepEqual(
    [idSlot?.tokenPath, idSlot?.role.fontId, idSlot?.role.fontWeight],
    ["text.graphic.data", "inter", 700],
  );
  assert.deepEqual(
    [badgeSlot?.tokenPath, badgeSlot?.role.fontId, badgeSlot?.role.fontWeight],
    ["text.graphic.data", "figtreeStudio", 700],
  );
  assert.deepEqual(deps.assets, swapped.assets);
  assert.equal(deps.filmFontSignature, swapped.filmFontSignature);
  const overrideIds = [preset];
  assert.notEqual(
    VideoThemeSnapshots.toResolvedTheme({ snapshot: theme, overrideIds }).hash,
    VideoThemeSnapshots.toResolvedTheme({ snapshot: swappedTheme, overrideIds })
      .hash,
  );
});

test("continuity shots traverse nested stock beats and composite diagram stock overrides", () => {
  const display = {
    family: "$atomic.fontFamily.code",
    weight: "$atomic.fontWeight.semibold",
  };
  const title = {
    family: "$atomic.fontFamily.primary",
    weight: "$atomic.fontWeight.medium",
  };
  const theme = makeIntegrationSnapshot({
    "data-pipeline": makeThemePatch({ graphic: { display } }),
    "dot-matrix": makeThemePatch({ graphic: { title } }),
  });
  const deps = getFontDependenciesFromFilm(makeContinuityNestedFilm(theme));
  assert.ok(
    deps.assets.some((asset) => {
      return asset.fontId === "inter" && asset.instanceId === "600";
    }),
  );
  assert.ok(
    deps.assets.some((asset) => {
      return asset.fontId === "figtreeStudio" && asset.instanceId === "500";
    }),
  );
  assert.ok(
    deps.bindings.some((binding) => {
      return (
        binding.scopePath.includes("diagram:0:stock:dot-matrix") &&
        binding.overrideIds[0] === "dot-matrix" &&
        binding.overrideIds[1] === "continuity-nested"
      );
    }),
  );
});

test("motion-lab includes CounterCard derived semibold tabular-nums font dependency", () => {
  const deps = getFontDependenciesFromFilm(
    makeMotionLabFilm(
      makeDerivedWeightTheme({ overrideId: "motion-lab", semiboldWeight: 600 }),
    ),
  );
  const counterBinding = deps.bindings.find(
    propEq("scopePath", "composition:motion-lab:counter"),
  );
  assert.deepEqual(
    [
      counterBinding?.rolePath,
      counterBinding?.fontId,
      counterBinding?.instanceId,
      counterBinding?.figures,
    ],
    ["text.stage.appBody", "figtreeStudio", "600", "tabular"],
  );
  assert.ok(
    deps.assets.some((asset) => {
      return asset.fontId === "figtreeStudio" && asset.instanceId === "600";
    }),
  );
  assert.ok(
    deps.instanceDigests.some((digest) => {
      return digest.fontId === "figtreeStudio" && digest.instanceId === "600";
    }),
  );
});

test("mutating atomic.fontWeight.semibold changes motion-lab filmFontSignature and assets", () => {
  const semibold600 = getFontDependenciesFromFilm(
    makeMotionLabFilm(
      makeDerivedWeightTheme({ overrideId: "motion-lab", semiboldWeight: 600 }),
    ),
  );
  const semibold500 = getFontDependenciesFromFilm(
    makeMotionLabFilm(
      makeDerivedWeightTheme({ overrideId: "motion-lab", semiboldWeight: 500 }),
    ),
  );
  assert.notEqual(semibold600.filmFontSignature, semibold500.filmFontSignature);
  assert.ok(
    semibold500.assets.some((asset) => {
      return asset.fontId === "figtreeStudio" && asset.instanceId === "500";
    }),
  );
  assert.equal(
    semibold500.assets.some((asset) => {
      return asset.fontId === "figtreeStudio" && asset.instanceId === "600";
    }),
    false,
  );
});

test("helper films include derived appBody semibold and bold font dependencies", () => {
  const theme = makeDerivedWeightTheme({
    overrideId: "count-to",
    semiboldWeight: 600,
    boldWeight: 700,
  });
  const deps = getFontDependenciesFromFilm(
    makeHelperFilm({ helper: "count-to", theme }),
  );
  const semibold = deps.bindings.find(
    propEq("scopePath", "helper:count-to:semibold"),
  );
  const bold = deps.bindings.find(propEq("scopePath", "helper:count-to:bold"));
  assert.deepEqual(
    [semibold?.fontId, semibold?.instanceId, semibold?.figures],
    ["figtreeStudio", "600", "tabular"],
  );
  assert.deepEqual([bold?.fontId, bold?.instanceId], ["figtreeStudio", "700"]);
  const figtreeIds = deps.assets
    .filter((asset) => {
      return asset.fontId === "figtreeStudio";
    })
    .map(prop("instanceId"));
  assert.deepEqual(figtreeIds, ["400", "600", "700"]);
});

test("mutating atomic semibold or bold weights changes helper filmFontSignature", () => {
  const base = getFontDependenciesFromFilm(
    makeHelperFilm({
      theme: makeDerivedWeightTheme({
        overrideId: "curve-out",
        semiboldWeight: 600,
        boldWeight: 700,
      }),
    }),
  );
  const changedSemibold = getFontDependenciesFromFilm(
    makeHelperFilm({
      theme: makeDerivedWeightTheme({
        overrideId: "curve-out",
        semiboldWeight: 500,
        boldWeight: 700,
      }),
    }),
  );
  const changedBold = getFontDependenciesFromFilm(
    makeHelperFilm({
      theme: makeDerivedWeightTheme({
        overrideId: "curve-out",
        semiboldWeight: 600,
        boldWeight: 500,
      }),
    }),
  );
  assert.notEqual(base.filmFontSignature, changedSemibold.filmFontSignature);
  assert.notEqual(base.filmFontSignature, changedBold.filmFontSignature);
});
