/** Voluntary Family Reunion checked SVG paint and live motion parity. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { ReunionCheckedLabel } from "../presets/VoluntaryFamilyReunion/ReunionCheckedLabel";
import { getReunionTimelineFromTheme } from "../presets/VoluntaryFamilyReunion/VoluntaryFamilyReunionTextGeometry";
import { StockTextSlotsContext } from "../primitives/StockTextSlotsContext";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SurveillanceTravelVaccinationReunionFixtures as fixtures } from "./SurveillanceTravelVaccinationReunionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/VoluntaryFamilyReunion/VoluntaryFamilyReunion.schema";

const preset = "voluntary-family-reunion";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _isSlotMountedAtFrame(slotId: string, frame: number): boolean {
  if (slotId === "invitations.0.acceptance") {
    return frame >= 36;
  }
  if (slotId === "invitations.1.acceptance") {
    return frame >= 54;
  }
  return true;
}

function _assertLiveFrameParity(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const pose = getReunionTimelineFromTheme(input, resolved)[frame];
  const liveTravel = motion.ramp(
    frame,
    60,
    motion.scale(48),
    motion.travel.easing,
  );
  const numMembers = pose.members.length;
  const liveXBySlot = new Map<string, number>();
  pose.members.forEach((member) => {
    const startX =
      (member.groupIndex === 0 ? 100 : 680) + member.memberIndex * 90;
    const finalX = 480 + (member.globalIndex - (numMembers - 1) / 2) * 90;
    const liveX = Motion.mix({ t: liveTravel, from: startX, to: finalX });
    assert.ok(Math.abs(liveX - member.x) < 1e-3);
    liveXBySlot.set(
      `groups.${member.groupIndex}.members.${member.memberIndex}.label`,
      liveX,
    );
  });
  const markup = fixtures.render(preset, input, source, frame);
  fixtures
    .slots(preset, input, source)
    .filter((slot) => {
      return _isSlotMountedAtFrame(slot.slotId, frame);
    })
    .forEach((slot) => {
      const measured = getStockTextLayoutFromSlot(slot);
      assert.equal(measured.ok, true, slot.slotId);
      const liveX = liveXBySlot.get(slot.slotId);
      assertGeospatialSlotPaint(
        measured.value,
        markup,
        liveX === undefined ? undefined : { x: liveX, y: slot.y },
      );
    });
}

function _getIssueSlotIds(
  input: Readonly<Input>,
  source: VideoThemeSource,
): string[] {
  return fixtures.report(preset, input, source).issues.map(prop("slotId"));
}

test("voluntary reunion painted SVG spans match preflight across acceptance and travel frames", () => {
  const source = fixtures.theme("figtreeStudio");
  const defaultInput = stockContracts[preset].defaultInput;
  const shownMembers = stockContracts[preset].fixtures[3].input;
  [defaultInput, shownMembers].forEach((input) => {
    assert.equal(fixtures.report(preset, input, source).ok, true);
    [24, 45, 84, 150].forEach((frame) => {
      _assertLiveFrameParity(input, source, frame);
    });
  });
  const hiddenMarkup = fixtures.render(preset, defaultInput, source, 150);
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="groups\.\d+\.members\./);
});

test("voluntary reunion admits and paints all twelve primary face and weight instances", () => {
  const shownMembers = stockContracts[preset].fixtures[3].input;
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = fixtures.patchDataText({ font, weight });
      const report = fixtures.report(preset, shownMembers, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      _assertLiveFrameParity(shownMembers, source, 84);
      _assertLiveFrameParity(shownMembers, source, 150);
    });
  });
});

test("voluntary reunion admits Classic and throws on isolated ReunionCheckedLabel renderDirect paint", () => {
  const shownMembers = stockContracts[preset].fixtures[3].input;
  const classic = fixtures.classic();
  assert.equal(fixtures.report(preset, shownMembers, classic).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, shownMembers, classic, 150);
  });
  const missingMember: Input = {
    ...shownMembers,
    groups: shownMembers.groups.map((group, groupIndex) => {
      return groupIndex === 0
        ? {
            ...group,
            members: group.members.map((member, memberIndex) => {
              return memberIndex === 0
                ? { ...member, label: "Member 界" }
                : member;
            }),
          }
        : group;
    }),
  };
  assert.deepEqual(_getIssueSlotIds(missingMember, fixtures.theme()), [
    "groups.0.members.0.label",
  ]);
  assert.throws(() => {
    return fixtures.renderDirect(preset, missingMember, fixtures.theme(), 84);
  }, /groups\.0\.members\.0\.label/);
  const missingScenario: Input = {
    ...shownMembers,
    scenarioCaption: "Fictional reunion 界",
  };
  assert.deepEqual(_getIssueSlotIds(missingScenario, fixtures.theme()), [
    "scenarioCaption",
  ]);
  assert.throws(() => {
    return fixtures.renderDirect(
      preset,
      missingScenario,
      fixtures.theme(),
      150,
    );
  }, /scenarioCaption/);
});

test("voluntary reunion rejects missing glyphs and ReunionCheckedLabel text mismatch", () => {
  const base = stockContracts[preset].defaultInput;
  const missingGlyphInput: Input = {
    ...base,
    meetingLabel: "Community meeting 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "meetingLabel" &&
          issue.reason === "unsupported-sequence"
        );
      }),
    );
    assert.throws(() => {
      return fixtures.render(preset, missingGlyphInput, source, 150);
    });
  });
  const source = fixtures.theme("figtreeStudio");
  const slots = fixtures.slots(preset, base, source);
  assert.throws(() => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source,
        element: "none",
        children: createElement(
          StockTextSlotsContext.Provider,
          { value: slots },
          createElement(
            "svg",
            null,
            createElement(ReunionCheckedLabel, {
              slotId: "meetingLabel",
              text: "Mismatched meeting",
            }),
          ),
        ),
      }),
    );
  }, /invalid-input slotContext/);
});
