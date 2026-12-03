/** Publication Snapshot Slice checked paint, face matrix, and glyph guards. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getSnapshotCellFromFrame } from "../presets/PublicationSnapshotSlice/getSnapshotCellFromFrame";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { PluginTransferSnapshotLeakFixtures as fixtures } from "./PluginTransferSnapshotLeakFixtures";
import type { VideoMotion } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/PublicationSnapshotSlice/PublicationSnapshotSlice.schema";

const preset = "publication-snapshot-slice";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _createClearedSnapshotInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    publication: {
      ...base.publication,
      label: "SAMPLE VIEW",
    },
  };
}

type SlotPaintState = {
  mounted: boolean;
  pose?: { x: number; y: number };
};

function _getSnapshotHeadingPose(
  input: Readonly<Input>,
  motion: Readonly<VideoMotion>,
  frame: number,
  selectedIndex: number,
): SlotPaintState {
  const destinationWidth = 400 / input.selection.columnIds.length;
  const headingProgress = motion.ramp(
    frame,
    92,
    motion.scale(3),
    motion.travel.easing,
  );
  return {
    mounted: true,
    pose: {
      x: 516 + selectedIndex * destinationWidth,
      y: 156 + 20 * headingProgress,
    },
  };
}

function _getSnapshotCellPose(
  input: Readonly<Input>,
  motion: Readonly<VideoMotion>,
  frame: number,
  selectedRow: number,
  selectedCol: number,
): SlotPaintState {
  const rowIndex = input.table.rows.findIndex((row) => {
    return row.id === input.selection.rowIds[selectedRow];
  });
  const columnIndex = input.table.columns.findIndex((col) => {
    return col.id === input.selection.columnIds[selectedCol];
  });
  const scene = getSnapshotCellFromFrame({
    input,
    frame,
    rowIndex,
    columnIndex,
    snapshot: true,
    motion,
  });
  return { mounted: true, pose: { x: scene.x + 8, y: scene.y + 23 } };
}

function _getSlotPoseAtFrame(
  input: Input,
  source: VideoThemeSource,
  frame: number,
  slotId: string,
): SlotPaintState {
  const motion = makeVideoMotionFromTokens(
    makeResolvedVideoThemeFromSource(source).semantic.motion,
  );
  const headingMatch = slotId.match(/^snapshot\.columns\.(\d+)\.label$/);
  if (headingMatch) {
    return _getSnapshotHeadingPose(
      input,
      motion,
      frame,
      Number(headingMatch[1]),
    );
  }
  const snapCellMatch = slotId.match(/^snapshot\.cells\.(\d+)\.(\d+)$/);
  if (snapCellMatch) {
    return _getSnapshotCellPose(
      input,
      motion,
      frame,
      Number(snapCellMatch[1]),
      Number(snapCellMatch[2]),
    );
  }
  if (slotId === "liveEdit.value") {
    return { mounted: frame >= 117 };
  }
  const sourceCellMatch = slotId.match(/^source\.cells\.(\d+)\.(\d+)$/);
  if (sourceCellMatch) {
    const row = input.table.rows[Number(sourceCellMatch[1])];
    const col = input.table.columns[Number(sourceCellMatch[2])];
    const isEdit =
      row.id === input.liveEdit.rowId && col.id === input.liveEdit.columnId;
    return { mounted: !isEdit || frame < 117 };
  }
  return { mounted: true };
}

function _assertPaintedFrame(
  input: Input,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const state = _getSlotPoseAtFrame(input, source, frame, slot.slotId);
    if (!state.mounted) {
      return;
    }
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup, state.pose);
  });
}

test("publication snapshot slice painted SVG spans match preflight across copy descent and live-edit poses", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const figtreeSource = fixtures.theme("figtreeStudio");
  assert.equal(fixtures.report(preset, defaultInput, figtreeSource).ok, true);
  [24, 70, 93, 120, 150].forEach((frame) => {
    _assertPaintedFrame(defaultInput, figtreeSource, frame);
  });

  const clearedInput = _createClearedSnapshotInput();
  const interSource = fixtures.theme("inter");
  assert.equal(fixtures.report(preset, clearedInput, interSource).ok, true);
  [24, 80, 150].forEach((frame) => {
    _assertPaintedFrame(clearedInput, interSource, frame);
  });
});

test("publication snapshot slice admits and paints all twelve primary face and weight instances", () => {
  const input = _createClearedSnapshotInput();
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = fixtures.patchDataText({ font, weight });
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("publication snapshot slice rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyph: Input = {
    ..._createClearedSnapshotInput(),
    liveEdit: {
      ...stockContracts[preset].defaultInput.liveEdit,
      value: "15 界",
    },
  };
  const classicReport = fixtures.report(
    preset,
    missingGlyph,
    fixtures.theme("arial"),
  );
  assert.equal(classicReport.ok, true, JSON.stringify(classicReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyph, fixtures.theme("arial"), 150);
  });

  const curatedReport = fixtures.report(
    preset,
    missingGlyph,
    fixtures.theme("figtreeStudio"),
  );
  assert.equal(curatedReport.ok, false);
  assert.ok(
    curatedReport.issues.some((issue) => {
      return (
        issue.slotId === "liveEdit.value" &&
        issue.reason === "unsupported-sequence"
      );
    }),
    JSON.stringify(curatedReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(
      preset,
      missingGlyph,
      fixtures.theme("figtreeStudio"),
      150,
    );
  });
});
