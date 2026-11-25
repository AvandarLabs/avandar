/** Sealed Handoff slot inventory and shipped fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SealedFoundationUncertaintyWorkFixtures as fixtures } from "./SealedFoundationUncertaintyWorkFixtures";
import type { Input } from "../presets/SealedHandoff/SealedHandoff.schema";

const preset = "sealed-handoff";

function _getSlotIds(input: Input): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map((slot) => {
    return slot.slotId;
  });
}

test("sealed handoff declares brief, address, and copy slots only when mounted", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const defaultSlots = fixtures.slots(preset, defaultInput, fixtures.theme());
  assert.deepEqual(_getSlotIds(defaultInput), [
    "brief.0.line",
    "brief.1.line",
    "address.sender",
    "address.recipient",
    "address.reference",
    "copy.contents",
    "copy.example",
  ]);
  assert.equal(
    defaultSlots.find((slot) => {
      return slot.slotId === "copy.contents";
    })?.envelopeTexts?.length,
    4,
  );

  const noRefInput: Input = {
    ...defaultInput,
    showExteriorReference: false,
    revealRule: "remain-sealed",
  };
  const noRefSlots = fixtures.slots(preset, noRefInput, fixtures.theme());
  assert.equal(_getSlotIds(noRefInput).includes("address.reference"), false);
  assert.equal(
    noRefSlots.find((slot) => {
      return slot.slotId === "copy.contents";
    })?.envelopeTexts?.length,
    3,
  );
  assert.deepEqual(_getSlotIds({ ...defaultInput, showLabels: false }), []);
});

test("sealed handoff classifies shipped fixtures honestly across Classic and curated faces", () => {
  const expectedPass: Readonly<Record<string, readonly string[]>> = {
    arial: ["default", "minimum", "dense", "changed"],
    figtreeStudio: ["default", "minimum", "changed"],
    inter: ["minimum", "changed"],
    jetbrainsMono: [],
  };
  (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
    (font) => {
      const source = fixtures.theme(font);
      stockContracts[preset].fixtures.forEach((fixture) => {
        const report = fixtures.report(preset, fixture.input, source);
        const shouldPass = expectedPass[font].includes(fixture.id);
        assert.equal(
          report.ok,
          shouldPass,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        if (shouldPass) {
          [18, 90, 150].forEach((frame) => {
            assert.doesNotThrow(() => {
              return fixtures.render(preset, fixture.input, source, frame);
            });
          });
        } else {
          assert.ok(
            report.issues.some((issue) => {
              return (
                issue.slotId === "copy.example" &&
                issue.reason === "height-overflow"
              );
            }),
            `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
          );
        }
      });
    },
  );
});
