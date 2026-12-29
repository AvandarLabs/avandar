import assert from "node:assert/strict";
import test from "node:test";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  CARBON_INPUT_NAMES,
  CARBON_INPUTS,
  carbonStage,
  drawCarbon,
  getMarkedBox,
  getMarkedInk,
  type Shot,
} from "./carbonStage";

const { timingThemes } = carbonStage;

/** The numbers and signs of a frame, in alphabetical order. */
function _listFigures(shot: Readonly<Shot>): string {
  return getWordsFromMarkup(drawCarbon(shot))
    .map(({ label }) => {
      return label;
    })
    .filter((label) => {
      return /^[-−=\d]/u.test(label);
    })
    .sort()
    .join(" ");
}

function _getHand(shot: Readonly<Shot>): { x: number; y: number } {
  const [, x, y] = drawCarbon(shot).match(
    /<circle\b[^>]*data-operator-hand[^>]*?cx="([^"]*)"[^>]*?cy="([^"]*)"/,
  )!;
  return { x: Number(x), y: Number(y) };
}

function _getWheel(shot: Readonly<Shot>): { x: number; y: number } {
  const wheel = getMarkedBox({
    markup: drawCarbon(shot),
    name: "data-transfer-valve",
  })!;
  return {
    x: (wheel.left + wheel.right) / 2,
    y: (wheel.top + wheel.bottom) / 2,
  };
}

test("an amount shows when its pipe or row arrives, and not before", () => {
  const steps = [
    { figures: "12", frames: [0, 12, 20, 54, 60.75, 70, 79.75] },
    { figures: "1 12", frames: [80, 85, 90.75] },
    { figures: "1 11 12", frames: [91, 92, 97.75] },
    { figures: "1 11 12 2", frames: [98, 101, 103.75] },
    { figures: "1 11 11 12 2 2 −", frames: [104, 107, 109.75] },
    { figures: "1 11 11 12 2 2 9 = −", frames: [110, 116, 150, 167] },
  ];
  timingThemes.forEach((themeName) => {
    steps.forEach(({ figures, frames }) => {
      frames.forEach((frame) => {
        assert.equal(
          _listFigures({ frame, themeName }),
          figures,
          `${themeName} f${frame}`,
        );
      });
    });
  });
});

test("every row of the operations shows its own amount before the sum", () => {
  const input = CARBON_INPUTS.changed;
  timingThemes.forEach((themeName) => {
    const read = (frame: number) => {
      return _listFigures({ frame, input, themeName });
    };
    assert.equal(read(91.75), "0 1 1", themeName);
    assert.equal(read(103.75), "0 1 1 1 2 3", themeName);
    assert.equal(read(109.75), "0 0 1 1 1 2 3 6 −", themeName);
    assert.equal(read(116), "-6 0 0 1 1 1 2 3 6 = −", themeName);
  });
});

test("the operator's hand is on the wheel on f54 and never past it", () => {
  timingThemes.forEach((themeName) => {
    const wheel = _getWheel({ frame: 54, themeName });
    const gaps = getQuarterFrames({ from: 12, to: 119 }).map((frame) => {
      const hand = _getHand({ frame, themeName });
      return {
        frame,
        gap: Math.hypot(hand.x - wheel.x, hand.y - wheel.y),
      };
    });
    const first = gaps.find(({ gap }) => {
      return gap < 1e-6;
    });
    assert.equal(first?.frame, 54, themeName);
    gaps.slice(1).forEach(({ frame, gap }, index) => {
      const where = `${themeName} f${frame}`;
      assert.ok(gap <= gaps[index].gap + 1e-9, where);
    });
    const [start, before] = [gaps[0], gaps[(34.75 - 12) * 4]];
    assert.equal(before.gap, start.gap, `${themeName} at rest`);
  });
});

test("the valve opens on the contact and nothing runs before f61", () => {
  CARBON_INPUT_NAMES.forEach((name) => {
    const input = CARBON_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const where = `${themeName} ${name}`;
      const draw = (frame: number) => {
        return drawCarbon({ frame, input, themeName });
      };
      const getGate = (frame: number) => {
        return getMarkedBox({
          markup: draw(frame),
          name: "data-valve-gate",
        });
      };
      const shut = getGate(53.75);
      assert.ok(shut, where);
      assert.deepEqual(getGate(20), shut, `${where} early`);
      const opened = getGate(54);
      assert.notDeepEqual(opened, shut, where);
      assert.equal(draw(57), draw(60.5), `${where} still`);
      [54, 60.5].forEach((frame) => {
        ["data-retained-ribbon", "data-released-ribbon"].forEach((mark) => {
          const flow = getMarkedInk({ markup: draw(frame), name: mark });
          assert.equal(flow.length, 0, `${where} f${frame} ${mark}`);
        });
        const fill = getMarkedInk({
          markup: draw(frame),
          name: "data-vessel-fill",
        });
        assert.equal(fill.length, 0, `${where} f${frame} fill`);
      });
    });
  });
});

test("both pipes only get longer and reach the vessel and the air by f80", () => {
  timingThemes.forEach((themeName) => {
    const read = (frame: number) => {
      const markup = drawCarbon({ frame, themeName });
      const [retained, released, vessel, air] = [
        "data-retained-ribbon",
        "data-released-ribbon",
        "data-storage-vessel",
        "data-air",
      ].map((name) => {
        return getMarkedBox({ markup, name });
      });
      return { retained, released, vessel, air };
    };
    const frames = getQuarterFrames({ from: 61, to: 91 });
    const states = frames.map(read);
    states.forEach(({ retained, released }, index) => {
      const where = `${themeName} f${frames[index]}`;
      assert.ok(retained && released, where);
      const before = states[index - 1];
      if (before?.retained && before.released) {
        assert.ok(retained.bottom >= before.retained.bottom - 1e-6, where);
        assert.ok(released.right >= before.released.right - 1e-6, where);
        assert.ok(released.top <= before.released.top + 1e-6, where);
      }
    });
    const end = read(80);
    assert.ok(end.retained!.bottom >= end.vessel!.top - 1, themeName);
    assert.ok(end.released!.top <= end.air!.bottom + 1, themeName);
    const early = read(76);
    assert.ok(early.released!.top > early.air!.bottom + 1, themeName);
  });
});

test("the vessel fills after the pipe arrives, up to the stored share", () => {
  CARBON_INPUT_NAMES.forEach((name) => {
    const input = CARBON_INPUTS[name];
    const { capturedTonnesCO2: all, releasedTonnesCO2: out } = input.capture;
    const share = (all - out) / all;
    timingThemes.forEach((themeName) => {
      const where = `${themeName} ${name}`;
      const getLevel = (frame: number) => {
        const markup = drawCarbon({ frame, input, themeName });
        const fill = getMarkedBox({ markup, name: "data-vessel-fill" });
        const [, height] = markup.match(/data-vessel-room="([^"]*)"/)!;
        return ((fill?.bottom ?? 0) - (fill?.top ?? 0)) / Number(height);
      };
      assert.equal(getLevel(80), 0, where);
      const levels = [80, 81, 84, 87, 90, 91].map(getLevel);
      levels.slice(1).forEach((level, index) => {
        assert.ok(level >= levels[index], where);
      });
      assert.ok(Math.abs(getLevel(91) - share) < 1e-6, where);
      assert.equal(getLevel(150), getLevel(91), where);
      if (share > 0.5) {
        assert.ok(getLevel(90) < share, where);
      }
    });
  });
});

test("nothing stored or released has no pipe, and a trace keeps its number", () => {
  const read = (name: keyof typeof CARBON_INPUTS) => {
    const markup = drawCarbon({ frame: 150, input: CARBON_INPUTS[name] });
    return {
      figures: getWordsFromMarkup(markup).map(({ label }) => {
        return label.replaceAll(/\s/g, "");
      }),
      retained: getMarkedInk({ markup, name: "data-retained-ribbon" }).length,
      released: getMarkedInk({ markup, name: "data-released-ribbon" }).length,
    };
  };
  assert.equal(read("changed").retained, 0);
  assert.ok(read("changed").released > 0);
  assert.equal(read("minimum").released, 0);
  assert.ok(read("minimum").retained > 0);
  const tiny = read("tinyStored");
  assert.ok(tiny.retained > 0);
  assert.equal(
    tiny.figures.filter((figure) => {
      return figure === "1e-7";
    }).length,
    2,
  );
  assert.ok(!tiny.figures.includes("0"));
});

test("without the net account its rows stay and the sum is gone", () => {
  const input = { ...CARBON_INPUTS.changed, showNetAccounting: false };
  timingThemes.forEach((themeName) => {
    [104, 110, 150].forEach((frame) => {
      const shot = { frame, input, themeName };
      const where = `${themeName} f${frame}`;
      assert.equal(_listFigures(shot), "0 1 1 1 2 3", where);
      const markup = drawCarbon(shot);
      const bracket = getMarkedInk({ markup, name: "data-net-bracket" });
      assert.equal(bracket.length, 0, where);
    });
  });
});

test("the picture is settled from f116 to the loop fade", () => {
  CARBON_INPUT_NAMES.forEach((name) => {
    const input = CARBON_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const settled = drawCarbon({ frame: 116, input, themeName });
      [120.5, 139.5, 150, 167].forEach((frame) => {
        const where = `${themeName} ${name} f${frame}`;
        assert.equal(drawCarbon({ frame, input, themeName }), settled, where);
      });
    });
  });
});

test("the operations change no part of the physical picture", () => {
  const getPhysical = (name: "default" | "negativeNet") => {
    const markup = drawCarbon({ frame: 150, input: CARBON_INPUTS[name] });
    const start = markup.indexOf("<g data-retained=");
    return markup.slice(start, markup.indexOf("<g data-emissions="));
  };
  assert.ok(getPhysical("default").length > 1000);
  assert.equal(getPhysical("negativeNet"), getPhysical("default"));
  const { figures } = {
    figures: _listFigures({ frame: 150, input: CARBON_INPUTS.negativeNet }),
  };
  assert.equal(figures, "-1 1 11 11 12 12 12 = −");
});

test("sums of decimal amounts have no digits that nobody wrote", () => {
  assert.equal(12.3 - 1.1, 11.200000000000001);
  assert.equal(0.1 + 0.2, 0.30000000000000004);
  assert.equal(
    _listFigures({ frame: 150, input: CARBON_INPUTS.decimals }),
    "0.1 0.2 0.3 1.1 10.9 11.2 11.2 12.3 = −",
  );
});
