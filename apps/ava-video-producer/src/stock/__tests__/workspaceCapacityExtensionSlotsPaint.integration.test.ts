import assert from "node:assert/strict";
import test from "node:test";
/** Workspace Capacity Extension painted SVG spans and 12-instance checks. */
import { propEq } from "@avandar/utils";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralCaptionFixtures as fixtures } from "./GeneralCaptionFixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const preset = "workspace-capacity-extension";

function _getRequestY(
  frame: number,
  decision: "expand" | "keep",
  motion: ReturnType<typeof makeVideoMotionFromTokens>,
): Readonly<{ seating: number; requestY: number }> {
  const seating =
    decision === "expand"
      ? motion.ramp(frame, 106, motion.scale(19), motion.travel.easing)
      : 0;
  const arrival = motion.ramp(
    frame,
    12,
    motion.scale(38),
    motion.travel.easing,
  );
  const requestY = Motion.mix({
    t: seating,
    from: Motion.mix({ t: arrival, from: 433, to: 419 }),
    to: 240,
  });
  return { seating, requestY };
}

test("workspace capacity extension checked paint matches Node preflight across pending and seated frames", () => {
  const input = stockContracts[preset].fixtures.find(
    propEq("id", "dense"),
  )!.input;
  const requestX = 90 + input.existingResources.length * 86;
  ["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
    const source = getChartSource(font);
    const theme = makeResolvedVideoThemeFromSource(source);
    const motion = makeVideoMotionFromTokens(theme.semantic.motion);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [0, 38, 114, 150].forEach((frame) => {
      const markup = fixtures.render(preset, input, source, frame);
      const isExpanded = input.choice.decision === "expand" && frame >= 125;
      const { seating, requestY } = _getRequestY(
        frame,
        input.choice.decision,
        motion,
      );
      [
        "copy.workspace",
        "copy.capacity",
        isExpanded
          ? "allowances.expandedAllowance"
          : "allowances.currentAllowance",
        "choice.label",
        "copy.retained",
        "copy.example",
        ...(seating < 1 ? ["copy.pending"] : []),
      ].forEach((slotId) => {
        assertGeospatialSlotPaint(report.layouts[slotId], markup);
      });
      input.existingResources.forEach((_, index) => {
        const tabX = 90 + index * 86;
        (["badge", "label"] as const).forEach((key) => {
          const layout = report.layouts[`existingResources.${index}.${key}`];
          assertGeospatialSlotPaint(layout, markup, {
            x: tabX + layout.slot.x,
            y: 240 + layout.slot.y,
          });
        });
      });
      input.requestedResources.forEach((_, index) => {
        const tabX = requestX + index * 86;
        (["badge", "label"] as const).forEach((key) => {
          const layout = report.layouts[`requestedResources.${index}.${key}`];
          assertGeospatialSlotPaint(layout, markup, {
            x: tabX + layout.slot.x,
            y: requestY + layout.slot.y,
          });
        });
      });
    });
  });
});

test("workspace capacity extension normalizes whitespace and hard breaks across all twelve primary face instances", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    copy: {
      workspace: "Shared\n  workspace",
      pending: "Pending\titems",
      capacity: "Slot\n  budget",
      retained: "Existing\tretained",
      example: "Fictional\texample",
    },
    choice: { decision: "expand" as const, label: "Team\texpands" },
    allowances: {
      currentAllowance: { label: "Starter\tcap", limit: 3 },
      expandedAllowance: { label: "Expanded\tcap", limit: 5 },
    },
    existingResources: base.existingResources.map((resource, index) => {
      return { ...resource, label: `Keep\n${index}` };
    }),
    requestedResources: base.requestedResources.map((resource, index) => {
      return { ...resource, label: `Add\t${index}` };
    }),
  };
  ["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
    ["400", "500", "600", "700"].forEach((weight) => {
      const source = GeneralFitTextFixtures.source(font, weight, 0.04);
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      const workspace = report.layouts["copy.workspace"];
      assert.ok(workspace.profile === "generic");
      assert.equal(workspace.style.font.fontId, font);
      assert.equal(workspace.style.font.weight, Number(weight));
      assert.equal(workspace.layout.lines[0].text, "SHARED WORKSPACE");
      const markup = fixtures.render(preset, input, source, 114);
      assertGeospatialSlotPaint(workspace, markup);
      assertGeospatialSlotPaint(report.layouts["copy.pending"], markup);
    });
  });
});
