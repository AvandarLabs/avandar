import assert from "node:assert/strict";
import test from "node:test";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import {
  getDistance,
  getUnion,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawReturn,
  getMarkedInk,
  getPlace,
  listTexts,
  RETURN_INPUT_NAMES,
  RETURN_INPUTS,
  returnStage,
} from "./returnStage";

const { timingThemes } = returnStage;
const { default: usual, changed, crossed, newActivities } = RETURN_INPUTS;
/** The frame on which each task touches the table. */
const CONTACTS = [105, 121, 137];
const SHEET = 'data-work-id="drawing"';

/** The number of leaders of a frame, by the sheet each one ends at. */
function _listTargets(markup: string): string[] {
  return Array.from(
    markup.matchAll(/data-review-target="([^"]*)"/g),
    ([, target]) => {
      return target;
    },
  );
}

test("the stage changes when the learner arrives, not on the way", () => {
  const stages = [
    { text: "Earlier lessons", frames: [0, 14, 27, 28, 40, 47.75] },
    { text: "Time away", frames: [48, 49, 60, 67, 73, 82, 90.75] },
    { text: "Return session", frames: [91, 92, 104, 138, 167] },
  ];
  timingThemes.forEach((themeName) => {
    stages.forEach(({ text, frames }) => {
      frames.forEach((frame) => {
        const texts = listTexts({ frame, themeName });
        assert.deepEqual(
          stages
            .map((stage) => {
              return stage.text;
            })
            .filter((other) => {
              return texts.includes(other);
            }),
          [text],
          `${themeName} f${frame}`,
        );
      });
    });
  });
});

test("learner and sheets leave at f28, land at f48 and are back at f91", () => {
  timingThemes.forEach((themeName) => {
    const read = (frame: number) => {
      return getPlace(drawReturn({ frame, themeName }), SHEET)!;
    };
    const start = read(0);
    [14, 27, 28].forEach((frame) => {
      assert.deepEqual(read(frame), start, `${themeName} f${frame}`);
    });
    const away = read(48);
    assert.ok(away.x - start.x > 450, `${themeName} is at the side table`);
    assert.ok(Math.abs(away.y - start.y) < 1e-6, `${themeName} has landed`);
    [49, 58, 67, 68].forEach((frame) => {
      assert.deepEqual(read(frame), away, `${themeName} f${frame}`);
    });
    const back = read(91);
    assert.ok(
      Math.hypot(back.x - start.x, back.y - start.y) < 1e-6,
      `${themeName} is back at the desk`,
    );
    assert.deepEqual(read(150), back, `${themeName} stays there`);
    const out = getQuarterFrames({ from: 28, to: 48 }).map(read);
    const home = getQuarterFrames({ from: 68, to: 91 }).map(read);
    [...out, ...home].forEach(({ y }) => {
      assert.ok(y <= start.y + 1e-6, `${themeName} sinks into the desk`);
    });
    [out, [...home].reverse()].forEach((places) => {
      places.slice(1).forEach((place, index) => {
        assert.ok(place.x >= places[index].x - 1e-6, `${themeName} turns back`);
      });
    });
  });
});

test("the way back is the way there", () => {
  const out = getQuarterFrames({ from: 28, to: 48 }).map((frame) => {
    return getPlace(drawReturn({ frame }), SHEET)!;
  });
  getQuarterFrames({ from: 68, to: 91 }).forEach((frame) => {
    const { x, y } = getPlace(drawReturn({ frame }), SHEET)!;
    const endIndex = Math.max(
      1,
      out.findIndex((place) => {
        return place.x >= x;
      }),
    );
    const [from, to] = [out[endIndex - 1], out[endIndex]];
    const share = to.x === from.x ? 0 : (x - from.x) / (to.x - from.x);
    const expected = from.y + share * (to.y - from.y);
    assert.ok(Math.abs(y - expected) < 1, `f${frame} ${y} ${expected}`);
  });
});

test("the learner and every sheet move as one", () => {
  timingThemes.forEach((themeName) => {
    const read = (frame: number) => {
      const markup = drawReturn({ frame, input: crossed, themeName });
      const learner = getPlace(markup, "data-learner")!;
      const inks = ["a", "b", "c"].map((id) => {
        return getPlace(markup, `data-work-id="${id}"`)!;
      });
      return inks.map(({ x, y }) => {
        return [x - learner.x, y - learner.y].map((offset) => {
          return Math.round(offset * 1e6) / 1e6;
        });
      });
    };
    const start = read(14);
    [28.5, 33.25, 40, 47.75, 48, 60, 73, 85.5, 91, 150].forEach((frame) => {
      assert.deepEqual(read(frame), start, `${themeName} f${frame}`);
    });
  });
});

test("each task touches the table on its own frame, with its words", () => {
  timingThemes.forEach((themeName) => {
    newActivities.returnActivities.forEach(({ id, label }, index) => {
      const contact = CONTACTS[index];
      const read = (frame: number) => {
        const markup = drawReturn({ frame, input: newActivities, themeName });
        return getPlace(markup, `data-activity-object="${id}"`);
      };
      const settled = read(contact)!;
      assert.deepEqual(read(150), settled, `${themeName} ${id}`);
      assert.ok(read(contact - 4)!.y < settled.y - 0.5, `${themeName} ${id}`);
      assert.equal(read(contact - 10), undefined, `${themeName} ${id}`);
      [contact - 1, contact - 0.25, contact, contact + 1].forEach((frame) => {
        assert.equal(
          listTexts({ frame, input: newActivities, themeName }).includes(label),
          frame >= contact,
          `${themeName} ${label} f${frame}`,
        );
      });
    });
  });
});

test("a review points at its sheet from its contact on, new work never does", () => {
  timingThemes.forEach((themeName) => {
    [
      { input: usual, frame: 104.75, targets: [] },
      { input: usual, frame: 105, targets: ["drawing"] },
      { input: usual, frame: 121, targets: ["drawing"] },
      { input: usual, frame: 150, targets: ["drawing"] },
      { input: changed, frame: 120.75, targets: ["drawing"] },
      { input: changed, frame: 121, targets: ["drawing", "drawing"] },
      { input: changed, frame: 150, targets: ["drawing", "drawing"] },
      { input: crossed, frame: 150, targets: ["c", "b", "a"] },
      { input: newActivities, frame: 150, targets: [] },
    ].forEach(({ input, frame, targets }) => {
      const markup = drawReturn({ frame, input, themeName });
      assert.deepEqual(_listTargets(markup), targets, `${themeName} f${frame}`);
    });
  });
});

test("periods, task words and leaders are whole on the frame they come", () => {
  timingThemes.forEach((themeName) => {
    [48, 91, ...CONTACTS].forEach((frame) => {
      const markup = drawReturn({ frame, input: crossed, themeName });
      const where = `${themeName} f${frame}`;
      listWordOpacities(markup).forEach(({ label, opacity }) => {
        assert.ok(opacity >= 0.9, `${where} ${label} ${opacity}`);
      });
      const leaders = getMarkedInk({ markup, name: "data-review-target" });
      assert.equal(leaders.length > 0, frame >= CONTACTS[0], where);
      leaders.forEach(({ opacity }) => {
        assert.ok(opacity >= 0.9, `${where} leader ${opacity}`);
      });
    });
  });
});

test("the teacher's hand is on each task from the moment it shows", () => {
  timingThemes.forEach((themeName) => {
    CONTACTS.forEach((contact, index) => {
      const { id } = newActivities.returnActivities[index];
      getQuarterFrames({ from: contact - 5, to: contact }).forEach((frame) => {
        const markup = drawReturn({ frame, input: newActivities, themeName });
        const [hand, card] = [
          { name: "data-teacher-palm" },
          { name: "data-activity-object", value: id },
        ].map((mark) => {
          return getUnion(getMarkedInk({ markup, ...mark }))!;
        });
        const where = `${themeName} ${id} f${frame}`;
        assert.ok(getDistance(hand, card) < 1, where);
      });
    });
  });
});

test("at a slower tempo the teacher walks longer, and is still there in time", () => {
  const isSame = (frame: number) => {
    return (
      drawReturn({ frame, themeName: "slow-tempo" }) === drawReturn({ frame })
    );
  };
  assert.ok(!isSame(96), "the teacher is not as far");
  assert.ok(isSame(105), "both are done");
});

test("the picture is settled from f137 to the loop fade", () => {
  RETURN_INPUT_NAMES.forEach((name) => {
    const input = RETURN_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const settled = drawReturn({ frame: 137, input, themeName });
      [138, 142, 150].forEach((frame) => {
        assert.equal(
          drawReturn({ frame, input, themeName }),
          settled,
          `${themeName} ${name} f${frame}`,
        );
      });
    });
  });
});
