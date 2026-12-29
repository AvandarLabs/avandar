import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getPaintedInkFromMarkup } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  ALIQUOT_INPUTS,
  aliquotStage,
  getFillsFromMarkup,
  TIMING_THEMES,
  WINDOWS,
} from "./aliquotStage";

const { draw, makeElement } = aliquotStage;

test("only the active pair is outlined, with its branch when lineage shows", () => {
  const getMarks = ({
    markup,
    mark,
  }: Readonly<{ markup: string; mark: string }>) => {
    return getPaintedInkFromMarkup(markup).flatMap(({ data, opacity }) => {
      return data[mark] !== undefined ? [{ id: data[mark], opacity }] : [];
    });
  };
  const getIds = (options: Readonly<{ markup: string; mark: string }>) => {
    return [...new Set(getMarks(options).map(prop("id")))];
  };
  Object.values(ALIQUOT_INPUTS).forEach((input) => {
    WINDOWS[input.aliquots.length]?.forEach(([start, end], active) => {
      const { id } = input.aliquots[active];
      const before = draw({ frame: start - 1, input });
      assert.ok(
        !getIds({ markup: before, mark: "data-active-tube" }).includes(id),
      );
      [start, end].forEach((frame) => {
        const markup = draw({ frame, input });
        assert.deepEqual(getIds({ markup, mark: "data-active-tube" }), [
          input.parent.id,
          id,
        ]);
        assert.deepEqual(
          getIds({ markup, mark: "data-active-lineage" }),
          input.showLineage ? [id] : [],
        );
        getMarks({ markup, mark: "data-active-tube" }).forEach(
          ({ opacity }) => {
            return assert.ok(opacity > 0.15, `f${frame}: ${opacity}`);
          },
        );
      });
    });
    const hold = draw({ frame: 120, input });
    assert.deepEqual(getIds({ markup: hold, mark: "data-active-tube" }), []);
    assert.deepEqual(getIds({ markup: hold, mark: "data-active-lineage" }), []);
  });
});

test("the opening stands by f33 and the picture holds from f112 to the fade", () => {
  TIMING_THEMES.forEach((themeName) => {
    [ALIQUOT_INPUTS.default, ALIQUOT_INPUTS.fourChildren].forEach((input) => {
      const isPainted = (frame: number) => {
        return getPaintedInkFromMarkup(draw({ frame, input, themeName })).some(
          ({ opacity }) => {
            return opacity > 0;
          },
        );
      };
      [11, 11.25, 11.5, 11.75].forEach((frame) => {
        assert.equal(isPainted(frame), false, `${themeName} f${frame}`);
      });
      assert.equal(isPainted(12), true, themeName);
      const opening = draw({ frame: 33, input, themeName });
      const opacities = [
        ...opening.matchAll(/data-opening="[^"]*" opacity="([^"]*)"/g),
      ];
      assert.ok(opacities.length > input.aliquots.length, themeName);
      opacities.forEach(([, opacity]) => {
        assert.equal(Number(opacity), 1, themeName);
      });
      const hold = draw({ frame: 112, input, themeName });
      [130, 150, 167].forEach((frame) => {
        assert.equal(draw({ frame, input, themeName }), hold, themeName);
      });
      assert.doesNotMatch(hold, /NaN|Infinity/);
    });
  });
});

test("an empty parent keeps its outline and its place", () => {
  const input = ALIQUOT_INPUTS.noRemainder;
  const markup = draw({ frame: 150, input });
  assert.equal(getFillsFromMarkup(markup)[0], 0);
  const outlines = getPaintedInkFromMarkup(markup).filter(({ data }) => {
    return data["data-tube-outline"] === input.parent.id;
  });
  assert.ok(outlines.length > 0);
  assert.match(markup, /aria-label="6 = 0 \+ 2 \+ 4"/);
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 34, 58, 59, 12, 101, 85, 33, 110, 47.25, 179, 0, 72];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: ALIQUOT_INPUTS.fourChildren });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
