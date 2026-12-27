import assert from "node:assert/strict";
import test from "node:test";
import { getStockRequestTextFitReport } from "../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../registry/stockContracts";
import {
  createGraphicTextPatch,
  drawStock,
} from "../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { exerciseBatch01Paint } from "./batch01Paint.fixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemePatch } from "../../videoTheme/videoTheme.types";
import type { StockRequest } from "../contracts/StockContract.types";

type ThemeWitness = { request: StockRequest; patch: VideoThemePatch };

function _strokePatch(width: string): VideoThemePatch {
  return { other: { video: { semantic: { stroke: { default: width } } } } };
}

function _prepareWitness({
  witness: { request, patch },
  themeId,
}: Readonly<{ witness: Readonly<ThemeWitness>; themeId: string }>) {
  const overrideIds = [request.preset];
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
    patches: [patch],
  });
  const source = VideoThemeSnapshots.toSource({ snapshot: theme, overrideIds });
  return { request, theme, overrideIds, source };
}

function _getClassicWitnesses(): readonly ThemeWitness[] {
  const dialogue = structuredClone(
    stockContracts["interpreted-case-dialogue"].defaultInput,
  );
  dialogue.turns[0].originalText = "W".repeat(48);
  const pocket = structuredClone(
    stockContracts["pocket-inference"].defaultInput,
  );
  pocket.model.detail = "W".repeat(28);
  const registration = structuredClone(
    stockContracts["coordinate-frame-registration"].defaultInput,
  );
  const coordinate = 0.0000010000000000000002;
  Object.assign(registration.landmarks[0], { x: coordinate, y: coordinate });
  registration.transform = { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 };
  registration.showCoordinatePairs = true;
  const tallLines = createGraphicTextPatch({ data: { lineHeight: 5.2 } });
  return [
    {
      request: { preset: "interpreted-case-dialogue", input: dialogue },
      patch: tallLines,
    },
    {
      request: { preset: "pocket-inference", input: pocket },
      patch: tallLines,
    },
    {
      request: { preset: "location-uncertainty-boundary" },
      patch: _strokePatch("24px"),
    },
    { request: { preset: "offline-ledger" }, patch: _strokePatch("88px") },
    {
      request: { preset: "coordinate-frame-registration", input: registration },
      patch: createGraphicTextPatch({ data: { lineHeight: 4.2 } }),
    },
  ];
}

_getClassicWitnesses().forEach((witness) => {
  test(`${witness.request.preset} retains Classic wrapping under theme overrides`, () => {
    const { request, theme, overrideIds, source } = _prepareWitness({
      witness,
      themeId: "classic",
    });
    const report = getStockRequestTextFitReport({
      request,
      theme,
      overrideIds,
    });
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    assert.doesNotThrow(drawStock.bind(null, request, source, 150));
  });
});

test("Classic rehearsal admits settled text even when live travel overshoots", () => {
  const { request, theme, overrideIds, source } = _prepareWitness({
    witness: {
      request: { preset: "linked-parameter-rehearsal" },
      patch: {
        other: {
          video: {
            semantic: {
              motion: {
                easingProfile: "authored",
                travel: { easing: [0.3, 1.6, 0.6, 1.6] },
              },
            },
          },
        },
      },
    },
    themeId: "classic",
  });
  const report = getStockRequestTextFitReport({ request, theme, overrideIds });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.match(
    drawStock(request, source, 150),
    /data-source-pointer="true" data-value="2"/u,
  );
  const [, travelling] =
    /data-source-pointer="true" data-value="([^"]*)"/u.exec(
      drawStock(request, source, 60),
    ) ?? [];
  assert.ok(Number(travelling) > 2 && Number(travelling) <= 4, travelling);
});

test("registration ordinals retain the published number slot keys", () => {
  const { request, theme, overrideIds, source } = _prepareWitness({
    witness: {
      request: { preset: "coordinate-frame-registration" },
      patch: {},
    },
    themeId: "figtree-studio",
  });
  const report = getStockRequestTextFitReport({ request, theme, overrideIds });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.ok(
    report.layouts["stock:coordinate-frame-registration::landmarks.0.number"],
  );
  assert.match(
    drawStock(request, source, 150),
    /data-text-slot="landmarks\.0\.number"/u,
  );
});

test("rehearsal phase hints follow the visible field at the authored cues", () => {
  const { request, theme, overrideIds, source } = _prepareWitness({
    witness: {
      request: { preset: "linked-parameter-rehearsal" },
      patch: {},
    },
    themeId: "figtree-studio",
  });
  const report = getStockRequestTextFitReport({ request, theme, overrideIds });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const cues = [
    [36, "baseline"],
    [37, "trial"],
    [102, "trial"],
    [144, "restored"],
  ] as const;
  cues.forEach(([frame, phase]) => {
    assert.ok(
      report.layouts[`stock:linked-parameter-rehearsal::phaseLabels.${phase}`],
    );
    assert.ok(
      drawStock(request, source, frame).includes(
        `data-text-slot="phaseLabels.${phase}"`,
      ),
    );
  });
});

test("curated rehearsal admits valid values between preflight sample frames", () => {
  const base = stockContracts["linked-parameter-rehearsal"].defaultInput;
  const { request, theme, overrideIds, source } = _prepareWitness({
    witness: {
      request: {
        preset: "linked-parameter-rehearsal",
        input: {
          ...base,
          source: {
            label: "S",
            baseline: 2,
            trial: 4,
            min: 0,
            max: 5,
            unit: "u",
          },
          outputs: [base.outputs[2], base.outputs[0]],
          showRules: false,
          showBaselineMarkers: false,
        },
      },
      patch: {
        other: {
          video: {
            semantic: {
              text: {
                graphic: { data: { lineHeight: 4.5, letterSpacing: 0.118 } },
              },
              motion: { easingProfile: "snappy" },
            },
          },
        },
      },
    },
    themeId: "inter-studio",
  });
  const report = getStockRequestTextFitReport({ request, theme, overrideIds });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.match(
    drawStock(request, source, 134),
    /data-text-slot="source\.value"/u,
  );
});

test("curated rehearsal checks overflowing animated values even at a settled frame", () => {
  const { request, theme, overrideIds, source } = _prepareWitness({
    witness: {
      request: { preset: "linked-parameter-rehearsal" },
      patch: createGraphicTextPatch({ data: { letterSpacing: 4 } }),
    },
    themeId: "figtree-studio",
  });
  const report = getStockRequestTextFitReport({ request, theme, overrideIds });
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "source.value" &&
        issue.field === "input.source" &&
        issue.reason === "line-overflow"
      );
    }),
    JSON.stringify(report.issues),
  );
  assert.throws(
    drawStock.bind(null, request, source, 150),
    /source\.value.*line-overflow/u,
  );
});

function _makeTeacherWitness(learner: boolean): ThemeWitness {
  const input = structuredClone(
    stockContracts["teacher-learning-cover"].defaultInput,
  );
  input.staff.teacher.label = "Teacher";
  input.staff.cover.label = "Cover";
  input.staff.mentor.label = "Mentor";
  input.showClassroomResponsibility = false;
  input.session.prompt = "Prompt";
  input.session.label = "Task";
  input.roomLabels = { classroom: "Class", supportSpace: "Room" };
  input.phaseLabels = { cover: "Cover", support: "Support", return: "Return" };
  input.caption = "Example";
  if (learner) {
    input.learners[3].label = "W".repeat(16);
  } else {
    input.phaseLabels.return = "W".repeat(20);
  }
  const data = learner
    ? { letterSpacing: 0.5, lineHeight: 2.2 }
    : { letterSpacing: 0.8, lineHeight: 3.4 };
  return {
    request: { preset: "teacher-learning-cover", input },
    patch: createGraphicTextPatch({ data }),
  };
}

type EnclosureWitness = ThemeWitness & { field: string; reason: string };
function _getPocketWitnesses(): readonly EnclosureWitness[] {
  const base = stockContracts["pocket-inference"].defaultInput;
  const device = {
    ...base,
    deviceShape: "phone" as const,
    input: { ...base.input, label: "Observe" },
  };
  const socket = {
    ...base,
    deviceShape: "phone" as const,
    showCutaway: true,
    model: { ...base.model, label: "Model" },
  };
  const response = {
    ...base,
    response: { ...base.response, label: "Response" },
  };
  return [
    {
      request: { preset: "pocket-inference", input: device },
      patch: _strokePatch("90px"),
      field: "input.label",
      reason: "word-overflow",
    },
    {
      request: { preset: "pocket-inference", input: socket },
      patch: { other: { video: { semantic: { corner: { chip: "260px" } } } } },
      field: "model.label",
      reason: "word-overflow",
    },
    {
      request: { preset: "pocket-inference", input: response },
      patch: _strokePatch("24px"),
      field: "response.label",
      reason: "height-overflow",
    },
  ];
}

const enclosureWitnesses: readonly EnclosureWitness[] = [
  {
    ..._makeTeacherWitness(false),
    field: "phaseLabels.return",
    reason: "height-overflow",
  },
  {
    ..._makeTeacherWitness(true),
    field: "learners.3.label",
    reason: "height-overflow",
  },
  ..._getPocketWitnesses(),
];
enclosureWitnesses.forEach(({ field, reason, ...witness }) => {
  test(`curated ${witness.request.preset} rejects ${field} outside its painted enclosure`, () => {
    const { request, theme, overrideIds, source } = _prepareWitness({
      witness,
      themeId: "figtree-studio",
    });
    const report = getStockRequestTextFitReport({
      request,
      theme,
      overrideIds,
    });
    assert.ok(
      report.issues.some((issue) => {
        return issue.field === `input.${field}` && issue.reason === reason;
      }),
      JSON.stringify(report.issues),
    );
    assert.throws(drawStock.bind(null, request, source, 150), /overflow/u);
  });
});

test("Coordinate Frame Registration enforces the wrapped context's own canvas", () => {
  const preset = "coordinate-frame-registration";
  const base = stockContracts[preset].defaultInput;
  const request = {
    preset,
    input: {
      ...base,
      copy: {
        ...base.copy,
        context: "WWWWWWWWWWWWWWWWWWWW WWWWWWWWWWWWWWWWWWW",
      },
    },
  } as const;
  const admitted = exerciseBatch01Paint(
    request,
    [
      createGraphicTextPatch({
        data: { letterSpacing: 0.8, lineHeight: 1.5 },
      }),
    ],
    150,
    "figtree-studio",
  );
  assert.equal(
    admitted.report.ok,
    true,
    JSON.stringify(admitted.report.issues),
  );
  const context =
    admitted.report.layouts[
      "stock:coordinate-frame-registration::copy.context"
    ];
  assert.ok(context?.profile === "generic");
  assert.equal(context.layout.lines.length, 2);
  assertGeospatialSlotPaint(context, admitted.draw());
  const rejected = exerciseBatch01Paint(
    request,
    [
      createGraphicTextPatch({
        data: { letterSpacing: 0.8, lineHeight: 40 },
      }),
    ],
    150,
    "figtree-studio",
  );
  assert.equal(rejected.report.ok, false);
  assert.partialDeepStrictEqual(rejected.report.issues, [
    {
      slotId: "copy.context",
      field: "input.copy.context",
      reason: "height-overflow",
    },
  ]);
  assert.throws(rejected.draw, /copy\.context: height-overflow/u);
});
