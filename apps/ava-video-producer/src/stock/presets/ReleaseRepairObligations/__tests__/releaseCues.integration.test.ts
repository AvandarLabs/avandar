import assert from "node:assert/strict";
import test from "node:test";
import { getUnion } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getFollowUps,
  getLabels,
  isBlocked,
  RELEASE_INPUTS,
  RELEASE_NAMES,
  releaseStage,
} from "./releaseStage";
import type { Shot } from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import type { Input } from "../ReleaseRepairObligations.schema";

const { drawShot, getMarkedBox, getMarkedInk, getTheme, timingThemes } =
  releaseStage;
const FOLLOW_UP_PHRASE = "Ready to share with follow-up";

function _getPage(shot: Readonly<Shot<Input>>) {
  const box = getMarkedBox({ ...shot, name: "data-release-artifact" })!;
  return { left: box.left, top: box.top };
}

function _getOpacity(
  shot: Readonly<Shot<Input> & Readonly<{ text: string }>>,
): number {
  return Math.max(
    0,
    ...getLabels(shot).map(({ opacity }) => {
      return opacity;
    }),
  );
}

/** The dashed lines on a frame, by the point each belongs to. */
function _getLines(shot: Readonly<Shot<Input>>) {
  return [...drawShot(shot).matchAll(/data-obligation-unfold="([^"]*)"/gu)].map(
    ([, id]) => {
      const ink = getMarkedInk({
        ...shot,
        name: "data-obligation-unfold",
        value: id,
      });
      return { id, box: getUnion(ink), opacity: ink[0]?.opacity ?? 0 };
    },
  );
}

test("only the bare page and its place are there before f12, and no owner before f36", () => {
  RELEASE_NAMES.filter((name) => {
    return name !== "minimum";
  }).forEach((name) => {
    const input = RELEASE_INPUTS[name];
    [0, 6, 11.75].forEach((frame) => {
      [input.artifact.label, input.recipientLabel].forEach((text) => {
        if (text !== input.labels.example) {
          assert.deepEqual(getLabels({ frame, input, text }), [], name);
        }
      });
      ["data-release-artifact", "data-recipient-bay"].forEach((mark) => {
        const ink = getMarkedInk({ frame, input, name: mark });
        assert.ok(ink.length > 0, `${name} f${frame} ${mark}`);
      });
      ["data-page-mark", "data-register-mark"].forEach((mark) => {
        assert.deepEqual(getMarkedInk({ frame, input, name: mark }), [], name);
      });
    });
    getFollowUps(input).forEach(({ owner }) => {
      assert.deepEqual(getLabels({ frame: 35.75, input, text: owner }), []);
    });
    assert.deepEqual(_getLines({ frame: 36, input }), [], name);
  });
});

test("the lines are traced from f36 on and join every follow-up at f66", () => {
  RELEASE_NAMES.forEach((name) => {
    const input = RELEASE_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const wanted = getFollowUps(input).map(({ id }) => {
        return id;
      });
      [66, 74, 81, 94].forEach((frame) => {
        const shot = { frame, input, themeName };
        const where = `${name} ${themeName} f${frame}`;
        const lines = _getLines(shot);
        assert.deepEqual(
          lines.map(({ id }) => {
            return id;
          }),
          wanted,
          where,
        );
        lines.forEach(({ id, box, opacity }) => {
          assert.ok(opacity >= 0.9, where);
          const row = getMarkedBox({
            ...shot,
            name: "data-register-mark",
            value: id,
          })!;
          assert.ok(box!.bottom >= row.top - 1, `${where} ${id}`);
        });
      });
    });
  });
  const lengths = getQuarterFrames({ from: 36.25, to: 65 }).map((frame) => {
    return _getLines({ frame, input: RELEASE_INPUTS.dense }).reduce(
      (sum, { box }) => {
        return sum + (box ? box.bottom - box.top : 0);
      },
      0,
    );
  });
  lengths.slice(1).forEach((length, index) => {
    assert.ok(length >= lengths[index] - 0.01, "a line is never taken back");
  });
  assert.ok(lengths[0] < 0.2 * lengths.at(-1)!);
});

test("every open follow-up has its owner and date beside it at f66", () => {
  RELEASE_NAMES.forEach((name) => {
    const input = RELEASE_INPUTS[name];
    timingThemes.forEach((themeName) => {
      getFollowUps(input).forEach(({ id, label, owner, dueLabel }) => {
        [66, 81, 106, 147, 165].forEach((frame) => {
          const shot = { frame, input, themeName };
          const where = `${name} ${themeName} f${frame} ${id}`;
          const mark = getMarkedBox({
            ...shot,
            name: "data-register-mark",
            value: id,
          })!;
          [label, owner, dueLabel].forEach((text) => {
            const inRow = getLabels({ ...shot, text }).filter(
              ({ top, bottom }) => {
                return (
                  (top + bottom) / 2 >= mark.top - 1 &&
                  (top + bottom) / 2 <= mark.bottom + 1
                );
              },
            );
            assert.ok(inRow.length > 0, `${where} ${text}`);
            assert.ok(inRow[0].opacity >= 0.9, `${where} ${text}`);
            assert.ok(inRow[0].left > mark.right, `${where} ${text}`);
          });
        });
      });
    });
  });
});

test("the decision is seen from f82 on and is whole at f94", () => {
  (["default", "changed", "allResolved", "customReady"] as const).forEach(
    (name) => {
      const input = RELEASE_INPUTS[name];
      const { labels } = input;
      const text = isBlocked(input)
        ? labels.held
        : name === "default"
          ? FOLLOW_UP_PHRASE
          : labels.ready;
      timingThemes.forEach((themeName) => {
        const where = `${name} ${themeName}`;
        const shot = { input, themeName, text };
        assert.equal(_getOpacity({ ...shot, frame: 81.75 }), 0, where);
        assert.ok(_getOpacity({ ...shot, frame: 82 }) > 0, where);
        [94, 106, 150, 165].forEach((frame) => {
          assert.ok(_getOpacity({ ...shot, frame }) >= 0.9, where);
        });
      });
    },
  );
});

test("only the usual ready words say that a follow-up is open", () => {
  const isSaid = ([input, text]: readonly [Input, string]): boolean => {
    return _getOpacity({ frame: 150, input, text }) >= 0.9;
  };
  const { labels } = RELEASE_INPUTS.default;
  const { default: usual, customReady, allResolved } = RELEASE_INPUTS;
  assert.ok(isSaid([usual, FOLLOW_UP_PHRASE]));
  assert.ok(!isSaid([usual, labels.ready]));
  assert.ok(isSaid([customReady, customReady.labels.ready]));
  assert.ok(!isSaid([customReady, FOLLOW_UP_PHRASE]));
  assert.ok(isSaid([allResolved, labels.ready]));
  assert.ok(!isSaid([allResolved, FOLLOW_UP_PHRASE]));
  assert.ok(isSaid([RELEASE_INPUTS.mixedShared, FOLLOW_UP_PHRASE]));
  assert.ok(isSaid([RELEASE_INPUTS.mixed, labels.held]));
  assert.ok(!isSaid([RELEASE_INPUTS.mixed, FOLLOW_UP_PHRASE]));
});

test("the open list and its head stand right under the decision", () => {
  (["default", "customReady", "blocked", "mixedShared"] as const).forEach(
    (name) => {
      const input = RELEASE_INPUTS[name];
      const { labels } = input;
      const decision = isBlocked(input)
        ? labels.held
        : name === "customReady"
          ? labels.ready
          : FOLLOW_UP_PHRASE;
      const [said] = getLabels({ frame: 150, input, text: decision });
      const [head] = getLabels({ frame: 150, input, text: labels.register });
      const [first] = getMarkedInk({
        frame: 150,
        input,
        name: "data-register-mark",
      });
      assert.ok(Math.abs(said.left - head.left) <= 3, name);
      assert.ok(head.top - said.bottom <= 24, name);
      assert.ok(first.top - head.bottom <= 16, name);
    },
  );
});

test("the lines fade from f95 to f106 without a jump", () => {
  timingThemes.forEach((themeName) => {
    const opacities = getQuarterFrames({ from: 94, to: 107 }).map((frame) => {
      return _getLines({ frame, themeName })[0]?.opacity ?? 0;
    });
    assert.ok(opacities[0] >= 0.9, themeName);
    assert.equal(opacities.at(-1), 0, themeName);
    opacities.slice(1).forEach((opacity, index) => {
      assert.ok(opacity <= opacities[index] + 1e-9, themeName);
    });
  });
  const steps = getQuarterFrames({ from: 95, to: 106 }).map((frame) => {
    return _getLines({ frame })[0]?.opacity ?? 0;
  });
  steps.slice(1).forEach((opacity, index) => {
    assert.ok(steps[index] - opacity <= 0.12, "gone within a few frames");
  });
});

test("the page sets out at f107, rests at f139, and a blocked one never moves", () => {
  RELEASE_NAMES.forEach((name) => {
    const input = RELEASE_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const [start, still, ...later] = [35, 107, 139, 147, 165, 179].map(
        (frame) => {
          return _getPage({ frame, input, themeName });
        },
      );
      const where = `${name} ${themeName}`;
      assert.deepEqual(still, start, where);
      later.forEach((place) => {
        assert.deepEqual(place, later[0], where);
      });
      assert.equal(later[0].left > start.left, !isBlocked(input), where);
      const bay = getMarkedBox({
        frame: 150,
        input,
        themeName,
        name: "data-recipient-bay",
      })!;
      const page = getMarkedBox({
        frame: 150,
        input,
        themeName,
        name: "data-release-artifact",
      })!;
      const isInBay = page.left >= bay.left && page.right <= bay.right;
      assert.equal(isInBay, !isBlocked(input), where);
      assert.ok(isInBay || page.right < bay.left, where);
    });
  });
});

/** The size of the marks of one point, on the page and in the list. */
function _getMarkSizes(shot: Readonly<Shot<Input> & Readonly<{ id: string }>>) {
  const { id } = shot;
  return ["data-page-mark", "data-register-mark"].map((name) => {
    const box = getMarkedBox({ ...shot, name, value: id })!;
    return (box.right - box.left) * (box.bottom - box.top);
  });
}

test("marks and rows answer once when the page has arrived", () => {
  (["default", "mixedShared"] as const).forEach((name) => {
    const input = RELEASE_INPUTS[name];
    getFollowUps(input).forEach(({ id }) => {
      const [before, during, after, later] = [140, 143.5, 147, 165].map(
        (frame) => {
          return _getMarkSizes({ frame, input, id });
        },
      );
      [0, 1].forEach((part) => {
        assert.ok(during[part] > before[part] * 1.05, `${name} ${id}`);
        assert.ok(Math.abs(after[part] - before[part]) < 0.01, `${name} ${id}`);
        assert.equal(later[part], after[part]);
      });
    });
  });
});

test("a heading is there only with a mark under it, and moves with the page", () => {
  RELEASE_NAMES.filter((name) => {
    // Their words are all alike, so none of them can be told apart.
    return !name.startsWith("dense") && name !== "minimum";
  }).forEach((name) => {
    const input = RELEASE_INPUTS[name];
    const { labels, issues, showResolvedIssues } = input;
    [
      {
        text: labels.resolved,
        marked: issues.filter(({ state }) => {
          return state === "resolved" && showResolvedIssues;
        }),
      },
      {
        text: labels.open,
        marked: issues.filter(({ state }) => {
          return state === "open";
        }),
      },
    ].forEach(({ text, marked }) => {
      const where = `${name} ${text}`;
      const offsets = [35, 81, 120, 147].map((frame) => {
        const shot = { frame, input };
        const heads = getLabels({ ...shot, text });
        assert.equal(heads.length, marked.length > 0 ? 1 : 0, where);
        if (marked.length === 0) {
          return undefined;
        }
        const page = _getPage(shot);
        assert.ok(heads[0].opacity >= 0.9, where);
        marked.forEach(({ id }) => {
          const mark = getMarkedBox({
            ...shot,
            name: "data-page-mark",
            value: id,
          })!;
          assert.ok(mark.top >= heads[0].bottom - 1, `${where} ${id}`);
        });
        return Math.round(100 * (heads[0].left - page.left));
      });
      assert.equal(new Set(offsets).size, 1, where);
    });
  });
});

test("the points keep their first numbers, hidden ones too", () => {
  const input = RELEASE_INPUTS.mixed;
  const markup = drawShot({ frame: 150, input });
  const numbers = [...markup.matchAll(/<text[^>]*>(?:<tspan[^>]*>)?(\d)</gu)]
    .map(([, number]) => {
      return number;
    })
    .sort();
  assert.deepEqual(numbers, ["1", "1", "3", "4", "4"]);
});

test("the approved phrase fits its place in every curated theme", () => {
  ["classic", "avandar", "figtree-studio", "inter-studio"].forEach(
    (themeName) => {
      assert.ok(getTheme(themeName));
      const [said] = getLabels({
        frame: 150,
        themeName,
        text: FOLLOW_UP_PHRASE,
      });
      const [head] = getLabels({
        frame: 150,
        themeName,
        text: RELEASE_INPUTS.default.labels.register,
      });
      const page = getMarkedBox({
        frame: 100,
        themeName,
        name: "data-release-artifact",
      })!;
      const bay = getMarkedBox({
        frame: 100,
        themeName,
        name: "data-recipient-bay",
      })!;
      assert.ok(said.top > page.bottom, themeName);
      assert.ok(said.right < bay.left, themeName);
      assert.ok(said.bottom < head.top, themeName);
      assert.ok(said.bottom - said.top <= 24, `${themeName} takes one line`);
    },
  );
});
