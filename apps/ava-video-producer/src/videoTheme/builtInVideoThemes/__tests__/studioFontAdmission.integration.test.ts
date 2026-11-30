/**
 * Red/green admission tests for the built-in `figtree-studio` and
 * `inter-studio` themes across graphic roles, stage roles, fitted/measurement
 * roles, stage helpers, fixed films, nested scopes, tabular numerals, picker
 * admission, and WCAG AA contrast on dark and light grounds.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { objectEntries, propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DemoTheme } from "../../../gallery/HelperGallery/demos/DemoTheme";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import { stockContracts } from "../../../stock/registry/stockContracts";
import { getTextStyleFromTypeStyle } from "../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { makeResolvedVideoThemeFromLibrary } from "../../makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary";
import { makeResolvedVideoThemeFromSource } from "../../makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import {
  BUILT_IN_VIDEO_THEME_IDS,
  BUILT_IN_VIDEO_THEMES,
} from "../../makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { TextContrast } from "../../TextContrast/TextContrast";
import {
  VIDEO_FONT_IDS,
  VIDEO_FONT_REGISTRY,
  type VideoFontId,
} from "../../videoFontRegistry/VideoFonts";
import { VideoThemeProvider } from "../../VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../VideoThemeSnapshots/VideoThemeSnapshots";
import type { StockRequest } from "../../../stock/contracts/StockContract.types";
import type { ResolvedTypeStyle } from "../../videoTheme.types";

type RoleGenericStyleCheck = {
  themeId: string;
  rolePath: string;
  role: ResolvedTypeStyle;
  expectedFontId: VideoFontId;
};

const STUDIO_THEMES = [
  { id: "figtree-studio", primaryFontId: "figtreeStudio" },
  { id: "inter-studio", primaryFontId: "inter" },
] as const;

const CODE_GRAPHIC_ROLES = new Set([
  "detail",
  "pill",
  "meta",
  "footnote",
  "field",
  "lineNumber",
  "code",
]);

const CODE_STAGE_ROLES = new Set(["command", "windowSubtitle"]);

const NUMERIC_GRAPHIC_ROLES = [
  "data",
  "figure",
  "value",
  "lineNumber",
  "footnote",
  "pill",
] as const;

const NUMERIC_STAGE_ROLES = ["figure", "heroFigure"] as const;

const LIGHT_GROUND_PATCH = {
  other: { video: { atomic: { swatch: { ground: "#f8fafc" } } } },
};

function _assertRoleGenericStyle({
  themeId,
  rolePath,
  role,
  expectedFontId,
}: Readonly<RoleGenericStyleCheck>): void {
  assert.equal(role.fontId, expectedFontId, `${themeId}:${rolePath}`);
  assert.equal(
    role.fontFamily,
    VIDEO_FONT_REGISTRY[expectedFontId].stack,
    `${themeId}:${rolePath} stack`,
  );
  const styleResult = getTextStyleFromTypeStyle({
    role,
    sizePx: role.fontSize,
    defaultLineHeight: 1.35,
  });
  assert.equal(styleResult.ok, true, `${themeId}:${rolePath} generic style`);
  if (styleResult.ok) {
    assert.equal(
      styleResult.value.profile,
      "generic",
      `${themeId}:${rolePath}`,
    );
  }
}

function DemoThemeProbe() {
  const styleEntries = new Map(Object.entries(DemoTheme.useDemoThemeStyle()));
  return createElement("span", {
    "data-body-font": String(styleEntries.get("--demo-font") ?? ""),
    "data-mono-font": String(styleEntries.get("--demo-mono") ?? ""),
  });
}

function _decodeHtmlAttr(raw: string): string {
  return raw.replaceAll("&quot;", '"').replaceAll("&#x27;", "'");
}

function _getDemoFontsForTheme(themeId: string): {
  bodyFont: string;
  monoFont: string;
} {
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: { library: BUILT_IN_VIDEO_THEMES, themeId },
      children: createElement(DemoThemeProbe),
    }),
  );
  const bodyMatch = markup.match(/data-body-font="([^"]*)"/);
  const monoMatch = markup.match(/data-mono-font="([^"]*)"/);
  return {
    bodyFont: _decodeHtmlAttr(bodyMatch?.[1] ?? ""),
    monoFont: _decodeHtmlAttr(monoMatch?.[1] ?? ""),
  };
}

test("built-in studio themes are registered and extend classic", () => {
  assert.ok(BUILT_IN_VIDEO_THEME_IDS.includes("figtree-studio"));
  assert.ok(BUILT_IN_VIDEO_THEME_IDS.includes("inter-studio"));
  assert.equal(BUILT_IN_VIDEO_THEMES.get("figtree-studio")?.extends, "classic");
  assert.equal(BUILT_IN_VIDEO_THEMES.get("inter-studio")?.extends, "classic");
});

test("video font registry admits the three curated studio faces", () => {
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((fontId) => {
    assert.ok(VIDEO_FONT_IDS.includes(fontId), `picker admits ${fontId}`);
  });
});

test("studio themes resolve every graphic and stage role to their primary and code faces", () => {
  STUDIO_THEMES.forEach(({ id, primaryFontId }) => {
    const theme = makeResolvedVideoThemeFromLibrary({
      library: BUILT_IN_VIDEO_THEMES,
      themeId: id,
    });
    assert.equal(theme.atomic.fontFamily.primary, primaryFontId);
    assert.equal(theme.atomic.fontFamily.code, "jetbrainsMono");
    Object.entries(theme.semantic.text.graphic).forEach(([roleName, role]) => {
      _assertRoleGenericStyle({
        themeId: id,
        rolePath: `text.graphic.${roleName}`,
        role,
        expectedFontId: CODE_GRAPHIC_ROLES.has(roleName)
          ? "jetbrainsMono"
          : primaryFontId,
      });
    });
    Object.entries(theme.semantic.text.stage).forEach(([roleName, role]) => {
      _assertRoleGenericStyle({
        themeId: id,
        rolePath: `text.stage.${roleName}`,
        role,
        expectedFontId: CODE_STAGE_ROLES.has(roleName)
          ? "jetbrainsMono"
          : primaryFontId,
      });
    });
  });
});

test("studio numeric roles request tabular figures supported by their measured faces", () => {
  STUDIO_THEMES.forEach(({ id }) => {
    const theme = makeResolvedVideoThemeFromLibrary({
      library: BUILT_IN_VIDEO_THEMES,
      themeId: id,
    });
    const numericRoles = [
      ...NUMERIC_GRAPHIC_ROLES.map((name) => {
        return [
          `text.graphic.${name}`,
          theme.semantic.text.graphic[name],
        ] as const;
      }),
      ...NUMERIC_STAGE_ROLES.map((name) => {
        return [`text.stage.${name}`, theme.semantic.text.stage[name]] as const;
      }),
    ];
    numericRoles.forEach(([rolePath, role]) => {
      assert.equal(
        role.fontVariantNumeric,
        "tabular-nums",
        `${id}:${rolePath}`,
      );
      const result = getTextStyleFromTypeStyle({
        role,
        sizePx: role.fontSize,
        defaultLineHeight: 1.35,
      });
      assert.equal(result.ok, true, `${id}:${rolePath}`);
      if (result.ok && result.value.profile === "generic") {
        assert.equal(result.value.figures, "tabular", `${id}:${rolePath}`);
      }
    });
  });
});

test("studio themes resolve stage helper demo fonts to admitted measured faces", () => {
  STUDIO_THEMES.forEach(({ id, primaryFontId }) => {
    const demoFonts = _getDemoFontsForTheme(id);
    assert.equal(demoFonts.bodyFont, VIDEO_FONT_REGISTRY[primaryFontId].stack);
    assert.equal(demoFonts.monoFont, VIDEO_FONT_REGISTRY.jetbrainsMono.stack);
  });
});

test("studio themes resolve fixed films to admitted primary and code faces", () => {
  STUDIO_THEMES.forEach(({ id, primaryFontId }) => {
    (["demo", "motion-lab", "title-study"] as const).forEach((filmId) => {
      const filmTheme = makeResolvedVideoThemeFromLibrary({
        library: BUILT_IN_VIDEO_THEMES,
        themeId: id,
        scope: { overrideIds: [filmId] },
      });
      const stage = filmTheme.semantic.text.stage;
      assert.equal(stage.wordmark.fontId, primaryFontId);
      assert.equal(stage.command.fontId, "jetbrainsMono");
    });
  });
});

test("studio themes preserve admitted measured faces across nested override scopes", () => {
  STUDIO_THEMES.forEach(({ id, primaryFontId }) => {
    const nested = makeResolvedVideoThemeFromSource(
      getScopedVideoThemeSource({
        outer: {
          library: BUILT_IN_VIDEO_THEMES,
          themeId: id,
          scope: { overrideIds: ["shared-object-handoff"] },
        },
        inner: { overrideIds: ["decision-fork"] },
      }),
    );
    assert.equal(nested.semantic.text.graphic.data.fontId, primaryFontId);
    assert.equal(nested.semantic.text.graphic.code.fontId, "jetbrainsMono");
  });
});

const KNOWN_SVG_OVERLAP_PRESETS = new Set([
  "aid-cargo-mode-handoff",
  "argument-bridge",
  "component-material-return",
  "compute-capacity-consolidation",
  "contact-window-overlap",
  "disclosure-aperture",
  "environmental-observation-gaps",
  "gis-layer-intersection-tally",
  "journal-receipts",
  "linked-parameter-rehearsal",
  "outreach-household-revisits",
  "person-led-support-calendar",
  "pooled-donor-allocation",
  "portable-work-transfer",
  "practice-to-work-sample",
  "private-case-conversation",
  "public-works-measurement-check",
  "qualify-apparent-conflict",
  "referral-return-acknowledgement",
  "report-page-bind",
  "resident-budget-ballots",
  "school-cost-satchel",
  "school-transition-rehearsal",
  "shared-workshop-booking",
  "term-limited-revenue-share",
  "wide-table-to-observations",
]);

test("studio themes pass every geometry-clean default stock preset with zero font-metric regressions", () => {
  const entries = objectEntries(stockContracts);
  STUDIO_THEMES.forEach(({ id }) => {
    const unexpectedFailures: string[] = [];
    const unexpectedlyPassing: string[] = [];
    entries.forEach(([presetId, contract]) => {
      const snapshot = VideoThemeSnapshots.fromLibrary({
        library: BUILT_IN_VIDEO_THEMES,
        themeId: id,
      });
      const report = getStockRequestTextFitReport({
        request: {
          preset: presetId,
          schemaVersion: 1,
          input: contract.defaultInput,
        } as StockRequest,
        theme: snapshot,
        revision: "studio-admission",
        item: presetId,
        overrideIds: [presetId],
      });
      const isKnownOverlap = KNOWN_SVG_OVERLAP_PRESETS.has(presetId);
      if (!isKnownOverlap && !report.ok) {
        unexpectedFailures.push(
          `${presetId}: ${report.issues[0]?.slotId} (${report.issues[0]?.reason})`,
        );
      }
      if (isKnownOverlap && report.ok) {
        unexpectedlyPassing.push(presetId);
      }
    });
    assert.deepEqual(unexpectedFailures, [], `${id} unexpected failures`);
    assert.deepEqual(
      unexpectedlyPassing,
      [],
      `${id} resolved known overlaps (remove from KNOWN_SVG_OVERLAP_PRESETS)`,
    );
  });
});

test("studio themes meet WCAG AA text contrast on dark and light grounds", () => {
  STUDIO_THEMES.forEach(({ id }) => {
    [false, true].forEach((isLightGround) => {
      const theme = makeResolvedVideoThemeFromLibrary({
        library: BUILT_IN_VIDEO_THEMES,
        themeId: id,
        scope: isLightGround ? { patches: [LIGHT_GROUND_PATCH] } : {},
      });
      const failures = TextContrast.listTextContrastFromTheme(theme)
        .filter(propEq("level", "fail"))
        .map((entry) => {
          return `${entry.path} ${entry.ratio.toFixed(2)}`;
        });
      assert.deepEqual(
        failures,
        [],
        `${id} (${isLightGround ? "light" : "dark"})`,
      );
    });
  });
});
