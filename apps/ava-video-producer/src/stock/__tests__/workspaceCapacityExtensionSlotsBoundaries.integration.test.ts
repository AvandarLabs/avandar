/** Geometry, face-boundary, and clearance tests for Workspace Capacity. */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { WorkspaceCapacityExtension } from "../presets/WorkspaceCapacityExtension/WorkspaceCapacityExtension";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralCaptionFixtures as fixtures } from "./GeneralCaptionFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "workspace-capacity-extension";
const roughProfile = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };

function _patchSource(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font, lineHeight),
    inner: { patches: [{ other: { video: { semantic } } }] },
  });
}

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
  field?: string,
): boolean {
  return report.issues.some((issue) => {
    return (
      issue.slotId === slotId &&
      issue.reason === reason &&
      (field === undefined || issue.field === field)
    );
  });
}

test("workspace capacity extension rejects missing glyphs while ignoring hidden labels and unshown expanded allowance", () => {
  const base = stockContracts[preset].defaultInput;
  const ignoredInput = {
    ...base,
    choice: { ...base.choice, decision: "keep" as const },
    allowances: {
      ...base.allowances,
      expandedAllowance: { ...base.allowances.expandedAllowance, label: "界" },
    },
    existingResources: base.existingResources.map((item, index) => {
      return index === 0 ? { ...item, label: "界" } : item;
    }),
    showResourceLabels: false,
  };
  assert.equal(fixtures.report(preset, ignoredInput).ok, true);
  const badInput = { ...base, copy: { ...base.copy, workspace: "界" } };
  assert.deepEqual(
    fixtures.report(preset, badInput).issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    [["copy.workspace", "unsupported-sequence"]],
  );
  assert.throws(() => {
    return fixtures.render(preset, badInput);
  }, /copy\.workspace/);
  [
    {},
    { ...base, extra: true },
    {
      ...base,
      requestedResources: [
        { id: base.existingResources[0].id, label: "Duplicate" },
      ],
    },
    {
      ...base,
      allowances: {
        currentAllowance: { label: "Now", limit: 5 },
        expandedAllowance: { label: "Later", limit: 5 },
      },
    },
  ].forEach((invalid) => {
    assert.throws(() => {
      return fixtures.slots(preset, invalid);
    });
  });
});

test("workspace capacity extension same-input face boundary passes Mono and rejects Figtree in preflight and drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    copy: { ...base.copy, retained: "W".repeat(42) },
  };
  const source = (font: string) => {
    return _patchSource(
      { text: { graphic: { data: { weight: "700", letterSpacing: 0.4 } } } },
      font,
      1.5,
    );
  };
  assert.equal(
    fixtures.report(preset, input, source("jetbrainsMono")).ok,
    true,
  );
  const report = fixtures.report(preset, input, source("figtreeStudio"));
  assert.deepEqual(
    report.issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    [["copy.retained", "line-overflow"]],
  );
  assert.throws(() => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source: source("figtreeStudio"),
        element: "none",
        children: createElement(WorkspaceCapacityExtension, {
          id: "capacity-face-boundary",
          input,
          frame: 150,
          accent: "#9fefca",
        }),
      }),
    );
  }, /copy\.retained/);
});

test("workspace capacity extension top headings clear each other, tray top, and rough tray shape", () => {
  const base = stockContracts[preset].defaultInput;
  const tallHeadings = {
    ...base,
    copy: {
      ...base.copy,
      workspace: "W".repeat(42),
      capacity: "W".repeat(42),
    },
    allowances: {
      currentAllowance: { label: "W".repeat(28), limit: 3 },
      expandedAllowance: { label: "W".repeat(28), limit: 5 },
    },
  };
  const tallSource = _patchSource(
    { text: { graphic: { data: { weight: "700", letterSpacing: 0.4 } } } },
    "inter",
    2.4,
  );
  const report = fixtures.report(preset, tallHeadings, tallSource);
  ["copy.workspace", "copy.capacity", "allowances.currentAllowance"].forEach(
    (slotId) => {
      assert.ok(
        _hasIssue(report, slotId, "height-overflow"),
        `${slotId}:${JSON.stringify(report.issues)}`,
      );
    },
  );
  const retainedBounds = fixtures.slots(preset, base).find((candidate) => {
    return candidate.slotId === "copy.retained";
  })!.availableBounds!;
  assert.ok(retainedBounds.y > 158);
  assert.equal(retainedBounds.y + retainedBounds.height, 219.5);
  const roughReport = fixtures.report(
    preset,
    base,
    _patchSource({ sketch: { shape: roughProfile } }),
  );
  assert.ok(
    _hasIssue(
      roughReport,
      "copy.retained",
      "unsupported-geometry",
      "sketch.shape",
    ),
  );
});

test("workspace capacity extension pending caption clears connector edge, example footer, and rough link", () => {
  const minimum = stockContracts[preset].fixtures.find((fixture) => {
    return fixture.id === "minimum";
  })!.input;
  const dense = stockContracts[preset].fixtures.find((fixture) => {
    return fixture.id === "dense";
  })!.input;
  const getPendingBounds = (input: typeof minimum) => {
    return fixtures.slots(preset, input).find((candidate) => {
      return candidate.slotId === "copy.pending";
    })!.availableBounds!;
  };
  assert.equal(getPendingBounds(minimum).width, 160);
  assert.equal(getPendingBounds(dense).width, 590);
  const tallPending = {
    ...minimum,
    copy: { ...minimum.copy, pending: "W".repeat(42) },
  };
  const pendingReport = fixtures.report(
    preset,
    tallPending,
    _patchSource(
      { text: { graphic: { data: { letterSpacing: 0.35 } } } },
      "figtreeStudio",
      2.2,
    ),
  );
  assert.ok(_hasIssue(pendingReport, "copy.pending", "height-overflow"));
  const roughReport = fixtures.report(
    preset,
    minimum,
    _patchSource({ sketch: { shape: roughProfile } }),
  );
  assert.ok(
    _hasIssue(
      roughReport,
      "copy.pending",
      "unsupported-geometry",
      "sketch.shape",
    ),
  );
});

test("workspace capacity extension example footer reserves pending tab bottom only when overlapping", () => {
  const minimum = stockContracts[preset].fixtures.find((fixture) => {
    return fixture.id === "minimum";
  })!.input;
  const getExampleBounds = (input: typeof minimum) => {
    return fixtures.slots(preset, input).find((candidate) => {
      return candidate.slotId === "copy.example";
    })!.availableBounds!;
  };
  assert.equal(getExampleBounds(minimum).y, 565.5);
  const shortExample = {
    ...minimum,
    copy: { ...minimum.copy, example: "Note" },
  };
  assert.ok(getExampleBounds(shortExample).y < 500);
  const roughBox = _patchSource({ sketch: { box: roughProfile } });
  assert.ok(
    _hasIssue(
      fixtures.report(preset, minimum, roughBox),
      "copy.example",
      "unsupported-geometry",
      "sketch.box",
    ),
  );
  assert.equal(
    fixtures.report(preset, shortExample, roughBox).issues.some((issue) => {
      return issue.slotId === "copy.example";
    }),
    false,
  );
});

test("workspace capacity extension resource tabs enforce 78x132 bounds, rounded corners, badge clearance, and rough boxes", () => {
  const base = stockContracts[preset].defaultInput;
  const tallLabels = {
    ...base,
    existingResources: base.existingResources.map((item, index) => {
      return index === 0 ? { ...item, label: "W".repeat(20) } : item;
    }),
    requestedResources: base.requestedResources.map((item, index) => {
      return index === 0 ? { ...item, label: "W".repeat(20) } : item;
    }),
  };
  const tallTabReport = fixtures.report(
    preset,
    tallLabels,
    _patchSource(
      { text: { graphic: { data: { letterSpacing: 0.35 } } } },
      "figtreeStudio",
      2.2,
    ),
  );
  ["existingResources.0.label", "requestedResources.0.label"].forEach(
    (slotId) => {
      assert.ok(
        _hasIssue(tallTabReport, slotId, "height-overflow"),
        `${slotId}:${JSON.stringify(tallTabReport.issues)}`,
      );
    },
  );
  const getBounds = (slotId: string, scale: number) => {
    return fixtures
      .slots(preset, base, _patchSource({ corner: { scale } }))
      .find((candidate) => {
        return candidate.slotId === slotId;
      })!.availableBounds!;
  };
  const sharpBadge = getBounds("existingResources.0.badge", 0);
  const roundedBadge = getBounds("existingResources.0.badge", 3);
  assert.equal(sharpBadge.x, 0.5);
  assert.equal(sharpBadge.width, 77);
  assert.ok(
    roundedBadge.x > sharpBadge.x && roundedBadge.width < sharpBadge.width,
  );
  assert.ok(getBounds("existingResources.0.label", 1).y >= 18);
  const roughReport = fixtures.report(
    preset,
    base,
    _patchSource({ sketch: { box: roughProfile } }),
  );
  [
    "existingResources.0.badge",
    "existingResources.0.label",
    "requestedResources.0.badge",
    "requestedResources.0.label",
  ].forEach((slotId) => {
    assert.ok(
      _hasIssue(roughReport, slotId, "unsupported-geometry", "sketch.box"),
    );
  });
});

test("workspace capacity extension preserves Classic admission with rough geometry and large scales", () => {
  const input = stockContracts[preset].defaultInput;
  const classicRough = _patchSource(
    {
      sketch: { box: roughProfile, shape: roughProfile },
      corner: { cell: 48, scale: 3 },
      stroke: { default: 12, outline: 12, scale: 3 },
    },
    "arial",
  );
  assert.equal(fixtures.report(preset, input, classicRough).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicRough, 150);
  });
});
