/** Report Page Bind travel easing, tempo, stagger, and rough checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { ConflictLatchBlocksReportFixtures as fixtures } from "./ConflictLatchBlocksReportFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "report-page-bind";

function _patchSemantic(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: fixtures.theme(font, 1.5),
    inner: { patches: [{ other: { video: { semantic } } }] },
  });
}

function _hasUnsupportedGeometry(
  report: TextFitReport,
  slotId: string,
  field: string,
): boolean {
  return report.issues.some((issue) => {
    return (
      issue.slotId === slotId &&
      issue.reason === "unsupported-geometry" &&
      issue.field === field
    );
  });
}

test("report page bind rejects uncertified travel easings while admitting valid tempo and stagger bounds", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    formatLabel: " ",
    showPageNumbers: false,
  };
  const travelOvershoot = _patchSemantic({
    motion: {
      easingProfile: "authored",
      travel: { easing: [0.3, 2, 0.6, 2] },
    },
  });
  const travelReport = fixtures.report(preset, input, travelOvershoot);
  assert.equal(travelReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      travelReport,
      "reportTitle",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "sections.0.heading",
        "motion.travel.easing",
      ) &&
      !_hasUnsupportedGeometry(
        travelReport,
        "destinationLabel",
        "motion.travel.easing",
      ),
    JSON.stringify(travelReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, travelOvershoot, 120);
  });

  const profileReport = fixtures.report(
    preset,
    input,
    _patchSemantic({
      motion: {
        easingProfile: "snappy",
        easingProfiles: { snappy: [0.3, -1, 0.7, 1] },
      },
    }),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      profileReport,
      "formatLabel",
      "motion.easingProfiles.snappy",
    ) &&
      _hasUnsupportedGeometry(
        profileReport,
        "sections.1.body",
        "motion.easingProfiles.snappy",
      ),
    JSON.stringify(profileReport.issues),
  );

  [
    { tempo: 0.8, staggerScale: 0 },
    { tempo: 1.5, staggerScale: 3 },
  ].forEach((motion) => {
    const source = _patchSemantic({ motion });
    const report = fixtures.report(preset, input, source);
    assert.equal(
      report.ok,
      true,
      `${JSON.stringify(motion)}:${JSON.stringify(report.issues)}`,
    );
    [60, 114, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
});

test("report page bind attributes rough box and rough shape accurately while preserving Classic admission", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    formatLabel: " ",
    showPageNumbers: false,
  };
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };

  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { box: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "reportTitle", "sketch.box") &&
      _hasUnsupportedGeometry(
        roughBoxReport,
        "sections.0.heading",
        "sketch.box",
      ) &&
      !_hasUnsupportedGeometry(
        roughBoxReport,
        "destinationLabel",
        "sketch.box",
      ),
    JSON.stringify(roughBoxReport.issues),
  );

  const roughShapeReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { shape: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "sections.0.heading",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "destinationLabel",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(roughShapeReport, "reportTitle", "sketch.shape"),
    JSON.stringify(roughShapeReport.issues),
  );

  const classicExtreme = _patchSemantic(
    {
      sketch: { box: rough, shape: rough },
      corner: { scale: 3 },
      stroke: { scale: 3 },
      motion: {
        easingProfile: "authored",
        tempo: 0.8,
        travel: { easing: [0.3, -1, 0.6, 2] },
      },
    },
    "arial",
  );
  assert.equal(
    fixtures.report(preset, stockContracts[preset].defaultInput, classicExtreme)
      .ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(
      preset,
      stockContracts[preset].defaultInput,
      classicExtreme,
      120,
    );
  });
});

test("report page bind catches section 2 growing-paper escapes under staggerScale 3 and accommodates late stagger", () => {
  const spread = stockContracts[preset].fixtures[3].input;
  const fittingThreeSection = {
    ...spread,
    formatLabel: " ",
    showPageNumbers: false,
  };
  const staggerThree = _patchSemantic(
    {
      motion: { staggerScale: 3, tempo: 1 },
      text: { graphic: { data: { weight: 700, letterSpacing: 0.3 } } },
    },
    "inter",
  );
  assert.equal(
    fixtures.report(preset, fittingThreeSection, staggerThree).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(preset, fittingThreeSection, staggerThree, 36);
  });

  const bodyEscape = {
    ...fittingThreeSection,
    sections: [
      fittingThreeSection.sections[0],
      fittingThreeSection.sections[1],
      {
        ...fittingThreeSection.sections[2],
        body: "WWWWWWWWWWWWWWWWWWWWWW WWWWWWWWWWWWWWWWWWWWWW WWWWWWWWWWWWWWWWWWWWWW",
      },
    ],
  };
  const bodyReport = fixtures.report(preset, bodyEscape, staggerThree);
  assert.equal(bodyReport.ok, false);
  assert.ok(
    bodyReport.issues.some((issue) => {
      return (
        issue.slotId === "sections.2.body" && issue.reason === "height-overflow"
      );
    }),
    JSON.stringify(bodyReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, bodyEscape, staggerThree, 36);
  }, /sections\.2\.body/);

  const headingEscape = {
    ...fittingThreeSection,
    sections: [
      fittingThreeSection.sections[0],
      fittingThreeSection.sections[1],
      { ...fittingThreeSection.sections[2], heading: "W".repeat(30) },
    ],
  };
  const headingReport = fixtures.report(preset, headingEscape, staggerThree);
  assert.equal(headingReport.ok, false);
  assert.ok(
    headingReport.issues.some((issue) => {
      return (
        issue.slotId === "sections.2.heading" &&
        issue.reason === "word-overflow"
      );
    }),
    JSON.stringify(headingReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, headingEscape, staggerThree, 36);
  }, /sections\.2\.heading/);

  const lateStagger = _patchSemantic(
    { motion: { stagger: { list: 30 }, staggerScale: 3, tempo: 1 } },
    "inter",
  );
  const lateReport = fixtures.report(preset, fittingThreeSection, lateStagger);
  assert.equal(lateReport.ok, true, JSON.stringify(lateReport.issues));
});
