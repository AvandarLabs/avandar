import assert from "node:assert/strict";
import test from "node:test";
import { registerStockPresetAssertions } from "../../../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { SvgAttributes } from "../../../../../../tests/helpers/SvgAttributes";
import { getWordsFromMarkup } from "../../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getDistance,
  getPaintedInkFromMarkup,
} from "../../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  DEFAULT_INPUT,
  CHANGED_INPUT,
  fixtures,
} from "../../ComponentMaterialReturn.fixtures";
import { ComponentMaterialReturnTestState } from "./ComponentMaterialReturnTestState";
import { getGrips, getPartSize } from "./partExpectations";

const {
  render: _render,
  getOperatorPartSample: _getOperatorPartSample,
  assertPartsAcrossFrames: _assertPartsAcrossFrames,
  assertWholePartsFollowTheirDeclaredDataOutputShell:
    _assertWholePartsFollowTheirDeclaredDataOutputShell,
  assertWholePartsFollowTheirDeclaredDataQuantity:
    _assertWholePartsFollowTheirDeclaredDataQuantity,
  assertTheOperatorGripsEachSelectedY: _assertTheOperatorGripsEachSelectedY,
  assertTheOperatorGripsEachSelectedXY: _assertTheOperatorGripsEachSelectedXY,
  options,
} = ComponentMaterialReturnTestState;

test("changed authored quantities reach their visible conserved destination", () => {
  const markup = _render({ frame: 150, input: CHANGED_INPUT });
  const attributes = SvgAttributes.fromMarker({ markup, marker: "assembled" });
  assert.equal(
    SvgAttributes.getNumberFromMarkup({ attributes, name: "data-quantity" }),
    2,
  );
  assert.notEqual(markup, _render({ frame: 24, input: CHANGED_INPUT }));
});

test("the physical object changes geometry while preserving its intact extent", () => {
  const before = SvgAttributes.fromMarker({
    markup: _render({ frame: 24 }),
    marker: "part",
  });
  const after = SvgAttributes.fromMarker({
    markup: _render({ frame: 150 }),
    marker: "part",
  });
  assert.notEqual(
    SvgAttributes.getNumberFromMarkup({ attributes: before, name: "x" }),
    SvgAttributes.getNumberFromMarkup({ attributes: after, name: "x" }),
  );
  assert.equal(
    SvgAttributes.getNumberFromMarkup({ attributes: before, name: "width" }),
    SvgAttributes.getNumberFromMarkup({ attributes: after, name: "width" }),
  );
});

registerStockPresetAssertions(options);

registerStockTextLayoutAssertions(options);

test("whole parts follow their declared destination with exact identities and mass at every seek", () => {
  fixtures.forEach(({ input }) => {
    const items = [...input.parts, ...input.replacementInputs];
    const initial = _render({ frame: 24, input: input });
    _assertPartsAcrossFrames({ input, items, initial });
    const assembled =
      input.parts
        .filter((part) => {
          return part.route === "reuse" || part.route === "repair";
        })
        .reduce((sum, part) => {
          return sum + part.massKg;
        }, 0) +
      input.replacementInputs.reduce((sum, part) => {
        return sum + part.massKg;
      }, 0);
    _assertWholePartsFollowTheirDeclaredDataQuantity({ input, assembled });
    _assertWholePartsFollowTheirDeclaredDataOutputShell({ input, assembled });
  });
});

test("the operator grips each selected part while all other components remain clear", () => {
  Array.from(fixtures).forEach(({ input }) => {
    const grips = getGrips(input);
    const { width } = getPartSize(input);
    const getSample = (
      frame: number,
    ): ReturnType<typeof _getOperatorPartSample> => {
      return _getOperatorPartSample({ frame, input });
    };
    const settled = getSample(150).parts;
    Array.from(
      { length: Math.max(0, Math.floor((109 - 31) / 0.25) + 1) },
      (_, sampleIndex) => {
        return 31 + sampleIndex * 0.25;
      },
    ).forEach((frame) => {
      const { index, handX, handY, parts, selected } = getSample(frame);
      assert.equal(
        index,
        grips.filter((grip) => {
          return grip <= frame;
        }).length - 1,
      );
      if (selected !== settled[index]) {
        const x = SvgAttributes.getNumberFromMarkup({
          attributes: selected,
          name: "x",
        });
        assert.equal(handX, x + width / 2);
        _assertTheOperatorGripsEachSelectedY({ handY, selected });
      }
      _assertTheOperatorGripsEachSelectedXY({
        parts,
        index,
        handX,
        handY,
        frame,
        input,
      });
    });
  });
});

test("hidden equation retains separate visible destination masses", () => {
  const markup = _render({
    frame: 150,
    input: { ...DEFAULT_INPUT, showMassEquation: false },
  });
  assert.match(markup, /aria-label="8 kg"/);
  assert.match(markup, /aria-label="3 kg"/);
  assert.match(markup, /aria-label="1 kg"/);
});

test("the returned heading clears the next full wrapped caption", () => {
  const returned = `界 ${"界".repeat(18)} ${"界".repeat(9)}`;
  const input = {
    ...fixtures[2].input,
    copy: { ...fixtures[2].input.copy, returned },
  };
  const words = getWordsFromMarkup(_render({ frame: 150, input }));
  const heading = words.find(({ label }) => {
    return label === returned;
  });
  assert.ok(heading);
  const below = words.filter(({ left, right, top }) => {
    return top > heading.top && left < heading.right && right > heading.left;
  });
  assert.ok(below.length > 0);
  below.forEach(({ label, top }) => {
    assert.ok(heading.bottom < top, label);
  });
});

test("visible route keys own the corresponding parts through their full paths", () => {
  Array.from([24, 40, 65, 89, 108, 150]).forEach((frame) => {
    const markup = _render({ frame: frame });
    Array.from([
      "reuse",
      "repair",
      "recycle",
      "residue",
      "replacement",
    ]).forEach((route) => {
      const key = markup.match(
        new RegExp(`<rect[^>]*data-route-key="${route}"[^>]*>`),
      )?.[0];
      assert.ok(key, `missing visible ${route} key`);
      const color = key.match(/fill="([^"]+)"/)![1];
      const parts = [
        ...markup.matchAll(
          new RegExp(
            `<rect[^>]*data-part="[^"]+"[^>]*data-route="${route}"[^>]*>`,
            "g",
          ),
        ),
      ];
      assert.ok(parts.length > 0);
      parts.forEach(([part]) => {
        return assert.equal(part.match(/stroke="([^"]+)"/)![1], color);
      });
    });
  });
});

test("the opened lid clears the full operator shape throughout handling", () => {
  const { input } = fixtures[2];
  Array.from({ length: 4 * 109 }, (_, sampleIndex) => {
    return sampleIndex * 0.25;
  }).forEach((frame) => {
    const ink = getPaintedInkFromMarkup(_render({ frame, input }));
    const [lid, operator] = ["data-returned-lid", "data-operator"].map(
      (name) => {
        return ink.filter(({ data }) => {
          return data[name] !== undefined;
        });
      },
    );
    assert.ok(operator.length > 0);
    assert.equal(lid.length > 0, frame < 23, `lid at ${frame}`);
    lid.forEach((board) => {
      operator.forEach((piece) => {
        assert.ok(
          getDistance(board, piece) > 1.5,
          `operator crosses lid at ${frame}`,
        );
      });
    });
  });
});
