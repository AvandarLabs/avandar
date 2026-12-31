import assert from "node:assert/strict";
import test from "node:test";
import { valNotEq } from "@avandar/utils";
import {
  getDistance,
  getPaintedInkFromMarkup,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getLettersFromMarkup,
  getPaintThemesForInput,
  REHEARSAL_INPUTS,
  rehearsalStage,
} from "./rehearsalStage";
import type { Input } from "../LinkedParameterRehearsal.schema";

const { draw } = rehearsalStage;

function _forEachPicture(
  check: (
    options: Readonly<{ input: Input; themeName: string; name: string }>,
  ) => void,
): void {
  Object.entries(REHEARSAL_INPUTS).forEach(([name, input]) => {
    getPaintThemesForInput(input).forEach((themeName) => {
      check({ input, themeName, name: `${name} ${themeName}` });
    });
  });
}

/** The words of each output's rule. */
function _getRuleTexts({ source, outputs }: Readonly<Input>): string[] {
  return outputs.map(({ multiplier, offset }) => {
    return `${multiplier} × ${source.label} + (${offset})`;
  });
}

test("a rule starts under its own heading and stands nearer to its row than the next", () => {
  _forEachPicture(({ input: shipped, themeName, name }) => {
    const input = { ...shipped, showRules: true };
    const letters = getLettersFromMarkup(
      draw({ frame: 150, input, themeName }),
    );
    const rules = _getRuleTexts(input);
    input.outputs.forEach((output, index) => {
      const y = 252 + index * 90;
      const inRow = letters.filter(({ baseline }) => {
        return baseline > y - 20 && baseline < y + 66;
      });
      const heading = inRow.find(({ label, left }) => {
        return label === output.label && left < 70;
      });
      const rule = inRow.find(({ label }) => {
        return label === rules[index];
      });
      assert.ok(heading && rule, `${name} ${index}`);
      assert.ok(Math.abs(rule.left - heading.left) < 2, `${name} ${index}`);
      const others = inRow.filter(valNotEq(rule));
      const nearest = Math.min(
        ...others.map((box) => {
          return getDistance(rule, box);
        }),
      );
      const nextHeading = letters.find(({ label, left, baseline }) => {
        return (
          index + 1 < input.outputs.length &&
          label === input.outputs[index + 1].label &&
          left < 70 &&
          baseline > y + 66
        );
      });
      assert.ok(
        !nextHeading || nearest < getDistance(rule, nextHeading),
        `${name} ${index}: ${nearest}`,
      );
    });
  });
});

test("no words run into each other, a line or a pointer, in any theme", () => {
  _forEachPicture(({ input, themeName, name }) => {
    [30, 60, 85, 93, 122, 150].forEach((frame) => {
      const markup = draw({ frame, input, themeName });
      const letters = getLettersFromMarkup(markup);
      const inks = getPaintedInkFromMarkup(markup);
      letters.forEach((box, index) => {
        const where = `${name} f${frame} ${JSON.stringify(box)}`;
        assert.ok(box.left >= 0 && box.right <= 960, where);
        assert.ok(box.top >= 0 && box.bottom <= 600, where);
        letters.slice(index + 1).forEach((other) => {
          assert.ok(
            !isOverlapping(box, other),
            `${where} ${JSON.stringify(other)}`,
          );
        });
        inks.forEach((ink) => {
          assert.ok(
            !isOverlapping(box, ink),
            `${where} ${JSON.stringify(ink)}`,
          );
        });
      });
    });
  });
});

test("no coupling crosses another on its way to its pointer", () => {
  Object.entries(REHEARSAL_INPUTS).forEach(([name, input]) => {
    [30, 60, 93].forEach((frame) => {
      const inks = getPaintedInkFromMarkup(draw({ frame, input }));
      const lines = input.outputs.map(({ id }) => {
        return inks.filter(({ data }) => {
          return data["data-coupling-id"] === id;
        });
      });
      lines.forEach((line, index) => {
        lines.slice(index + 1).forEach((other) => {
          // Every coupling leaves the source on the same way down.
          const isCrossing = line.slice(1).some((piece) => {
            return other.slice(1).some((otherPiece) => {
              return isOverlapping(piece, otherPiece);
            });
          });
          assert.ok(!isCrossing, `${name} f${frame}`);
        });
      });
    });
  });
});

/** The couplings of a frame by output, without anything else. */
function _getCouplingPaths(markup: string): string[] {
  return [
    ...markup.matchAll(/<g data-coupling-id="[^"]*">.*?d="([^"]*)"/g),
  ].map(([, path]) => {
    return path;
  });
}

test("a coupling only opens where a rule passes, and is whole without it", () => {
  Object.entries(REHEARSAL_INPUTS).forEach(([name, input]) => {
    const [shown, hidden] = [true, false].map((showRules) => {
      return _getCouplingPaths(
        draw({ frame: 90, input: { ...input, showRules } }),
      );
    });
    assert.deepEqual(
      shown.map((path) => {
        return path.replaceAll(/ V[\d.]+ M[\d.]+ [\d.]+(?= V)/g, "");
      }),
      hidden,
      name,
    );
    hidden.forEach((path) => {
      assert.equal(path.split("M").length, 2, name);
    });
    const isOpen = shown.some((path, index) => {
      return path !== hidden[index];
    });
    const hasLongRules = ["dense", "adjacentTicks", "longRules"].includes(name);
    assert.equal(isOpen, hasLongRules, name);
  });
});

test("turning rules off leaves every other mark where it was", () => {
  _forEachPicture(({ input, themeName, name }) => {
    const [shown, hidden] = [true, false].map((showRules) => {
      return draw({ frame: 90, input: { ...input, showRules }, themeName });
    });
    const withoutCouplings = [shown, hidden].map((markup) => {
      return markup
        .replaceAll(/<g data-rule="[^"]*">.*?<\/text><\/g>/g, "")
        .replaceAll(/<g data-coupling-id="[^"]*">.*?<\/g>/g, "");
    });
    assert.equal(withoutCouplings[0], withoutCouplings[1], name);
  });
});
