import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { registerStockPresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import {
  createGraphicTextPatch,
  drawStock,
} from "../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { DisclosureAperture } from "./DisclosureAperture";
import { disclosureApertureContract } from "./DisclosureAperture.contract";
import {
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
} from "./DisclosureAperture.fixtures";
import { inputSchema } from "./DisclosureAperture.schema";
import type { VideoThemePatch } from "../../../videoTheme/videoTheme.types";

function _theme(themeId: string, patch: VideoThemePatch) {
  return VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
    patches: [patch],
  });
}

function _request(value: string, disclosure: "retain" | "share") {
  return {
    preset: "disclosure-aperture" as const,
    input: {
      ...DEFAULT_INPUT,
      direction: "right-to-left" as const,
      showPolicyMarks: false,
      fields: [{ id: "probe", label: "Row label", value, disclosure }],
    },
  };
}

function _draw({
  request,
  theme,
  frame,
}: Readonly<{
  request: ReturnType<typeof _request>;
  theme: ReturnType<typeof _theme>;
  frame: number;
}>) {
  return drawStock(
    request,
    VideoThemeSnapshots.toSource({ snapshot: theme, overrideIds: [] }),
    frame,
  );
}

test("Disclosure Aperture keeps Classic wrapped admission and checks curated row height", () => {
  const patch = createGraphicTextPatch({ data: { lineHeight: 2 } });
  const request = _request("W".repeat(28), "retain");
  const classic = _theme("classic", patch);
  assert.equal(
    getStockRequestTextFitReport({ request, theme: classic }).ok,
    true,
  );
  assert.match(
    _draw({ request, theme: classic, frame: 110 }),
    /data-original-field="probe"/u,
  );
  ["figtree-studio", "inter-studio"].forEach((themeId) => {
    const theme = _theme(themeId, patch);
    const report = getStockRequestTextFitReport({ request, theme });
    const issue = report.issues.find((item) => {
      return (
        item.slotId === "fields.0.value" && item.reason === "height-overflow"
      );
    });
    assert.deepEqual(issue?.fieldPath, ["input", "fields", 0, "value"]);
    assert.throws(() => {
      return _draw({ request, theme, frame: 110 });
    }, /fields\.0\.value: height-overflow/u);
  });
});

test("Disclosure Aperture rejects a curated copy with uncertified travel between sample frames", () => {
  const request = _request("Row value", "share");
  const patch = {
    other: {
      video: {
        semantic: { motion: { travel: { easing: [0.3, 0.5, 0.6, 1.8] } } },
      },
    },
  } satisfies VideoThemePatch;
  const frames = [51, 52, 53, 54, 55, 56];
  const classic = _theme("classic", patch);
  assert.equal(
    getStockRequestTextFitReport({ request, theme: classic }).ok,
    true,
  );
  frames.forEach((frame) => {
    return assert.match(
      _draw({ request, theme: classic, frame }),
      /data-outbound-copy="probe"/u,
    );
  });
  ["figtree-studio", "inter-studio"].forEach((themeId) => {
    const theme = _theme(themeId, patch);
    const report = getStockRequestTextFitReport({ request, theme });
    ["label", "value"].forEach((field) => {
      const issue = report.issues.find((item) => {
        return (
          item.slotId === `copies.0.${field}` &&
          item.reason === "unsupported-geometry"
        );
      });
      assert.deepEqual(issue?.fieldPath, ["input", "fields", 0, field]);
    });
    frames.forEach((frame) => {
      return assert.throws(() => {
        return _draw({ request, theme, frame });
      }, /copies\.0\.label: unsupported-geometry \(field fields\.0\.label\)/u);
    });
  });
});

function _render({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: typeof DEFAULT_INPUT }>): string {
  return renderToStaticMarkup(
    createElement(
      "svg",
      { viewBox: "0 0 960 600" },
      createElement(DisclosureAperture, {
        frame,
        input,
        accent: "#aabbcc",
        id: "test",
      }),
    ),
  );
}

test("only declared share fields produce outbound copies while every original remains", () => {
  Array.from(fixtures).forEach((fixture) => {
    const markup = _render({ frame: 150, input: fixture.input });
    assert.equal(
      (markup.match(/data-original-field=/g) ?? []).length,
      fixture.input.fields.length,
    );
    assert.equal(
      (markup.match(/data-outbound-copy=/g) ?? []).length,
      fixture.input.fields.filter(propEq("disclosure", "share")).length,
    );
    fixture.input.fields.forEach(({ id, disclosure }) => {
      return assert.equal(
        markup.includes(`data-outbound-copy="${id}"`),
        disclosure === "share",
      );
    });
  });
});

test("all-retain creates zero outbound copies or apertures at every frame", () => {
  const input = {
    ...DEFAULT_INPUT,
    fields: DEFAULT_INPUT.fields.map((field) => {
      return {
        ...field,
        disclosure: "retain" as const,
      };
    }),
  };
  Array.from(
    { length: Math.max(0, Math.ceil((180 - 0) / 1)) },
    (_, sampleIndex) => {
      return 0 + sampleIndex * 1;
    },
  ).forEach((frame) => {
    const markup = _render({ frame: frame, input: input });
    assert.equal(
      (markup.match(/data-original-field=/g) ?? []).length,
      input.fields.length,
    );
    assert.doesNotMatch(markup, /data-outbound-copy=|data-open-aperture=/);
  });
});

registerStockPresetAssertions({
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  contract: disclosureApertureContract,
  invalidInputs,
  render: _render,
  excludedTextFields: ["id", "disclosure", "direction"],
});

test("both directions move real copy transforms across the boundary and close each aperture", () => {
  Array.from(["left-to-right", "right-to-left"] as const).forEach(
    (direction) => {
      const input = { ...DEFAULT_INPUT, direction };
      const before = _render({ frame: 18, input: input }),
        decisive = _render({ frame: 48, input: input }),
        hold = _render({ frame: 150, input: input });
      assert.doesNotMatch(before, /data-outbound-copy=/);
      assert.match(decisive, /data-open-aperture="topic"/);
      assert.doesNotMatch(hold, /data-open-aperture=/);
      const original = hold.match(
        /data-original-field="topic" transform="translate\((\d+) (\d+)\)"/,
      );
      const copy = hold.match(
        /data-outbound-copy="topic" transform="translate\((\d+) (\d+)\)"/,
      );
      assert.ok(original);
      assert.ok(copy);
      assert.equal(
        Number(original[1]),
        direction === "left-to-right" ? 60 : 540,
      );
      assert.equal(Number(copy[1]), direction === "left-to-right" ? 540 : 60);
      assert.equal(original[2], copy[2]);
    },
  );
});

test("all label, value and policy-mark toggles retain exact source and outbound quantities", () => {
  Array.from([true, false]).forEach((showLabels) => {
    [true, false].forEach((showValues) => {
      Array.from([true, false]).forEach((showPolicyMarks) => {
        const markup = _render({
          frame: 150,
          input: {
            ...DEFAULT_INPUT,
            showLabels,
            showValues,
            showPolicyMarks,
          },
        });
        assert.equal((markup.match(/data-original-field=/g) ?? []).length, 3);
        assert.equal((markup.match(/data-outbound-copy=/g) ?? []).length, 2);
        assert.equal(
          markup.includes('aria-label="Blue crate"'),
          showLabels && showValues,
        );
        assert.equal(markup.includes('aria-label="Example note"'), showLabels);
        assert.equal(markup.includes("data-policy-mark="), showPolicyMarks);
        if (!showLabels) {
          assert.doesNotMatch(markup, /<text/);
        }
      });
    });
  });
});
