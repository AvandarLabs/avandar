import assert from "node:assert/strict";
import test from "node:test";
/** Atomic Outbox Commit painted spans, 12 faces, legacy role, glyphs. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { OutboxCacheDriftFixtures as fixtures } from "./OutboxCacheDriftFixtures";

const preset = "atomic-outbox-commit";

test("atomic outbox commit checked paint matches Node preflight across provisional and committed frames", () => {
  const input = stockContracts[preset].defaultInput;
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const source = getChartSource(font);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);

    const provisionalMarkup = fixtures.render(preset, input, source, 75);
    [
      "copy.context",
      "change.recordLabel",
      "labels.local",
      "labels.outbox",
      "copy.before",
      "change.before",
      "change.id.local",
      "proposal.local.pending",
      "proposal.local.after",
      "proposal.journal.pending",
      "proposal.journal.after",
      "proposal.journal.id",
      "labels.committed",
    ].forEach((slotId) => {
      assertGeospatialSlotPaint(report.layouts[slotId], provisionalMarkup);
    });

    const committedMarkup = fixtures.render(preset, input, source, 150);
    [
      "copy.context",
      "change.recordLabel",
      "labels.local",
      "labels.outbox",
      "copy.after",
      "change.after.local",
      "change.id.local",
      "ticket.pendingLabel",
      "change.after.ticket",
      "change.id.ticket",
      "labels.committed",
    ].forEach((slotId) => {
      assertGeospatialSlotPaint(report.layouts[slotId], committedMarkup);
    });
  });
});

test("atomic outbox commit preserves measured spans and literal underlines across all twelve primary face instances", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    change: {
      ...stockContracts[preset].defaultInput.change,
      before: "  ",
      after: "a\nb",
    },
  };
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    (["400", "500", "600", "700"] as const).forEach((weight) => {
      const source = GeneralFitTextFixtures.source(font, weight, 0.04);
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      const localAfter = report.layouts["change.after.local"];
      assert.ok(localAfter.profile === "generic");
      assert.equal(localAfter.style.font.fontId, font);
      assert.equal(localAfter.style.font.weight, Number(weight));
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(localAfter, markup);
      assertGeospatialSlotPaint(report.layouts["change.after.ticket"], markup);
      assertGeospatialSlotPaint(report.layouts["ticket.pendingLabel"], markup);
      assert.match(markup, /data-literal-underline=""/);
    });
  });
});

test("atomic outbox commit retains large valid Classic data role while generic rejects overflowing literal cells", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    change: {
      id: "ID-1",
      recordLabel: "A",
      before: "BEFORE-VAL",
      after: "AFTER-VALUE",
    },
    labels: {
      local: "A",
      outbox: "A",
      pending: "A",
      committed: "A",
      aborted: "A",
    },
    copy: { context: "A", before: "A", after: "A" },
  };
  const largeRole = (font: string) => {
    return getScopedVideoThemeSource({
      outer: getChartSource(font),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  text: {
                    graphic: {
                      data: { size: 48, weight: "700", letterSpacing: 0.4 },
                    },
                  },
                },
              },
            },
          },
        ],
      },
    });
  };
  assert.equal(fixtures.report(preset, input, largeRole("arial")).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, largeRole("arial"), 150);
  });
  const genericReport = fixtures.report(preset, input, largeRole("inter"));
  assert.equal(genericReport.ok, false);
  assert.ok(
    genericReport.issues.some(propEq("slotId", "change.after.ticket")),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, largeRole("inter"), 150);
  }, /change\.after/);
});

test("atomic outbox commit rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    change: {
      ...base.change,
      after: "界 value",
    },
  };
  const source = getChartSource("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "change.after.ticket" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /change\.after/);
});
