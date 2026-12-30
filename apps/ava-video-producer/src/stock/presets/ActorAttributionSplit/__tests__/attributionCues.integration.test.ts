import assert from "node:assert/strict";
import test from "node:test";
import { getMarkedBox } from "../../ComponentMaterialReturn/__tests__/materialStage";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  ATTRIBUTION_INPUTS,
  attributionStage,
  drawAttribution,
  ENTRY_CUES,
  getExpectedAccount,
  getMarkOpacity,
  listTextOpacities,
} from "./attributionStage";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import type { Input } from "../ActorAttributionSplit.schema";
import type { Shot } from "./attributionStage";

const { timingThemes } = attributionStage;
const { default: usual, changed, swapped, dense } = ATTRIBUTION_INPUTS;
/** An opacity from which a word or a mark counts as fully readable. */
const READABLE = 0.9;
const RECORD_LEFT = 555;

/** Whether a frame shows a text at all, and whether it can be read. */
function _getTextOpacity({
  text,
  ...shot
}: Readonly<Shot & Readonly<{ text: string }>>): number {
  return Math.max(
    0,
    ...listTextOpacities(shot)
      .filter(({ label }) => {
        return label === text;
      })
      .map(({ opacity }) => {
        return opacity;
      }),
  );
}

/** What the written rows of a frame say, from the top down. */
function _listRows(shot: Readonly<Shot>): string[][] {
  const markup = drawAttribution(shot);
  const words = getWordsFromMarkup(markup);
  const { input = usual } = shot;
  return input.events.flatMap(({ id }) => {
    const row = getMarkedBox({ markup, name: "data-stamp-event", value: id });
    const texts = words.filter((word) => {
      return (
        row !== undefined &&
        word.left > RECORD_LEFT &&
        word.top >= row.top &&
        word.bottom <= row.bottom
      );
    });
    return texts.length > 0
      ? [
          texts.map(({ label }) => {
            return label;
          }),
        ]
      : [];
  });
}

/** Where the mark of an entry is, or undefined while it is not painted. */
function _getMark({
  index,
  ...shot
}: Readonly<Shot & Readonly<{ index: number }>>): Box | undefined {
  const { id } = (shot.input ?? usual).events[index];
  const markup = drawAttribution(shot);
  return getMarkedBox({ markup, name: "data-record-mark", value: id });
}

function _getCenter({ left, right, top, bottom }: Box): {
  x: number;
  y: number;
} {
  return { x: (left + right) / 2, y: (top + bottom) / 2 };
}

/** The rows an input leads to, in its own order. */
function _getExpectedRows(input: Input): string[][] {
  return input.events.map((event) => {
    return [event.label, getExpectedAccount({ input, event })];
  });
}

test("the opening has both people, one shared stamp and one head", () => {
  timingThemes.forEach((themeName) => {
    const texts = listTextOpacities({ frame: 14, themeName }).flatMap(
      ({ label, opacity }) => {
        return opacity >= READABLE ? [label] : [];
      },
    );
    const { copy, collaborators, accounts } = usual;
    assert.deepEqual(
      [...texts].sort(),
      [
        copy.ledger,
        copy.shared,
        copy.example,
        accounts[0].label,
        collaborators[0].label,
        collaborators[1].label,
      ].sort(),
      themeName,
    );
  });
});

test("an entry is written whole on its frame, and not before it", () => {
  timingThemes.forEach((themeName) => {
    [usual, changed, swapped, dense].forEach((input) => {
      ENTRY_CUES.forEach(({ write }, index) => {
        const rows = _getExpectedRows(input);
        const read = (frame: number): string[][] => {
          return _listRows({ frame, input, themeName });
        };
        const where = `${themeName} row ${index + 1}`;
        assert.deepEqual(read(write - 0.25), rows.slice(0, index), where);
        assert.deepEqual(read(write), rows.slice(0, index + 1), where);
        const id = input.events[index].id;
        const shot = { input, themeName, name: "data-stamp-event", value: id };
        assert.equal(getMarkOpacity({ ...shot, frame: write - 0.25 }), 0);
        assert.ok(getMarkOpacity({ ...shot, frame: write }) >= READABLE);
      });
    });
  });
});

test("the mark of an entry leaves and lands on its own frames", () => {
  timingThemes.forEach((themeName) => {
    ENTRY_CUES.forEach(({ leave, land }, index) => {
      const read = (frame: number): Box | undefined => {
        return _getMark({ index, frame, themeName });
      };
      const where = `${themeName} entry ${index + 1}`;
      assert.equal(read(leave - 0.25), undefined, where);
      const start = read(leave);
      const target = read(150);
      assert.ok(start && target, where);
      assert.deepEqual(read(land), target, where);
      const late = _getCenter(read(land - 0.25)!);
      assert.notDeepEqual(late, _getCenter(target), where);
      assert.ok(start.right < 515, `${where} starts at the stamp`);
      assert.ok(target.left > RECORD_LEFT, `${where} ends in the record`);
    });
  });
});

test("the mark never runs back and never leaps", () => {
  timingThemes.forEach((themeName) => {
    ENTRY_CUES.forEach(({ leave, land }, index) => {
      if (themeName !== "classic" && index !== 2) {
        return;
      }
      const places = getQuarterFrames({ from: leave, to: land }).map(
        (frame) => {
          return _getCenter(_getMark({ index, frame, themeName })!);
        },
      );
      const steps = places.slice(1).map((place, step) => {
        const before = places[step];
        assert.ok(place.x >= before.x - 1e-6, `${themeName} ${index} ${step}`);
        return Math.hypot(place.x - before.x, place.y - before.y);
      });
      const [last, previous] = [steps.at(-1)!, steps.at(-2)!];
      assert.ok(last <= previous * 1.5 + 0.2, `${themeName} ${last}`);
    });
  });
});

test("the mark moves the same way without guides", () => {
  const input = { ...usual, showActionGuides: false };
  ENTRY_CUES.forEach(({ leave, land, write }, index) => {
    [leave, leave + 5, land - 1, land].forEach((frame) => {
      assert.deepEqual(
        _getMark({ index, frame, input }),
        _getMark({ index, frame }),
      );
    });
    const name = "data-action-guide";
    const read = (frame: number): number => {
      return getMarkOpacity({ frame, name });
    };
    assert.equal(read(leave - 0.25), 0);
    assert.ok(read(leave) > 0);
    assert.ok(read(land) >= READABLE);
    assert.equal(read(write), 0);
    assert.equal(getMarkOpacity({ frame: land, name, input }), 0);
  });
});

test("a guide runs from the person who acts to the stamp they use", () => {
  [usual, changed, swapped].forEach((source) => {
    const input = { ...source, showActionGuides: true };
    ENTRY_CUES.forEach(({ land }, index) => {
      const event = input.events[index];
      const markup = drawAttribution({ frame: land, input });
      const guide = getMarkedBox({
        markup,
        name: "data-action-guide",
        value: event.id,
      });
      const person = getMarkedBox({
        markup,
        name: "data-collaborator",
        value: event.collaboratorId,
      });
      const stamp =
        event.phase === "shared"
          ? getMarkedBox({ markup, name: "data-shared-stamp" })
          : getMarkedBox({
              markup,
              name: "data-own-stamp",
              value: event.collaboratorId,
            });
      assert.ok(guide && person && stamp);
      assert.ok(guide.left > 105 && guide.left < 125);
      const isBeside = guide.top < person.bottom && guide.bottom > person.top;
      assert.ok(isBeside, `entry ${index + 1}`);
      const gap = Math.max(
        stamp.left - guide.right,
        stamp.top - guide.bottom,
        guide.top - stamp.bottom,
      );
      assert.ok(gap >= 0 && gap <= 6, `entry ${index + 1} ${gap}`);
    });
  });
});

test("the shared stamp fades where it stands, and own stamps take over", () => {
  timingThemes.forEach((themeName) => {
    const shared = (frame: number): number => {
      return getMarkOpacity({ frame, themeName, name: "data-shared-stamp" });
    };
    const own = (frame: number): number[] => {
      return usual.collaborators.map(({ id }) => {
        const mark = { name: "data-own-stamp", value: id };
        return getMarkOpacity({ frame, themeName, ...mark });
      });
    };
    assert.ok(shared(62.75) >= READABLE, themeName);
    assert.deepEqual(own(62.75), [0, 0], themeName);
    assert.ok(shared(66) < shared(62.75), themeName);
    assert.deepEqual(own(77.75), [0, 0], themeName);
    [93, 110, 150].forEach((frame) => {
      assert.equal(shared(frame), 0, `${themeName} f${frame}`);
      const isSeated = own(frame).every((opacity) => {
        return opacity >= READABLE;
      });
      assert.ok(isSeated, `${themeName} f${frame}`);
    });
  });
  const place = (frame: number): Box | undefined => {
    const markup = drawAttribution({ frame });
    return getMarkedBox({ markup, name: "data-shared-stamp" });
  };
  assert.deepEqual(place(70), place(14));
});

test("the words of the second phase wait for the change", () => {
  const { copy } = usual;
  timingThemes.forEach((themeName) => {
    [copy.choice, copy.individual].forEach((text) => {
      const read = (frame: number): number => {
        return _getTextOpacity({ text, frame, themeName });
      };
      assert.equal(read(62.75), 0, `${themeName} ${text}`);
      assert.ok(read(93) >= READABLE, `${themeName} ${text}`);
    });
    assert.ok(
      _getTextOpacity({ text: copy.choice, frame: 64, themeName }) > 0,
      themeName,
    );
  });
});

test("divider and history words stand on f138, below the shared rows", () => {
  timingThemes.forEach((themeName) => {
    const text = usual.copy.historyLimit;
    const name = "data-history-divider";
    assert.equal(_getTextOpacity({ text, frame: 137.75, themeName }), 0);
    assert.equal(getMarkOpacity({ name, frame: 137.75, themeName }), 0);
    assert.ok(_getTextOpacity({ text, frame: 138, themeName }) >= READABLE);
    assert.ok(getMarkOpacity({ name, frame: 138, themeName }) >= READABLE);
  });
  const markup = drawAttribution({ frame: 138 });
  const [second, third] = [1, 2].map((index) => {
    const value = usual.events[index].id;
    return getMarkedBox({ markup, name: "data-stamp-event", value })!;
  });
  const divider = getMarkedBox({ markup, name: "data-history-divider" })!;
  const words = getWordsFromMarkup(markup).find(({ label }) => {
    return label === usual.copy.historyLimit;
  })!;
  assert.ok(second.bottom < words.top && words.top - second.bottom < 20);
  assert.ok(words.bottom < divider.top && divider.bottom < third.top);
});

test("a written row never changes again", () => {
  const read = (shot: Readonly<{ frame: number; id: string }>): string => {
    const { frame, id } = shot;
    const markup = drawAttribution({ frame });
    return markup
      .slice(markup.indexOf(`data-event="${id}"`))
      .split("data-event=")[1];
  };
  ENTRY_CUES.slice(0, 3).forEach(({ write }, index) => {
    const { id } = usual.events[index];
    const written = read({ frame: write, id });
    [write + 0.25, write + 10, 124, 130, 138, 150, 167].forEach((frame) => {
      if (frame > write) {
        assert.equal(
          read({ frame, id }),
          written,
          `row ${index + 1} f${frame}`,
        );
      }
    });
  });
});

test("everything stands still from f138 to the loop fade", () => {
  timingThemes.forEach((themeName) => {
    const settled = drawAttribution({ frame: 138, themeName });
    [145, 150, 167].forEach((frame) => {
      assert.equal(drawAttribution({ frame, themeName }), settled, themeName);
    });
  });
});

test("the change of accounts takes the time the theme gives it", () => {
  const read = (themeName: string): number => {
    return getMarkOpacity({
      frame: 68,
      themeName,
      name: "data-shared-stamp",
    });
  };
  assert.ok(read("slow-tempo") > read("classic"));
  assert.ok(read("fast-tempo") < read("classic"));
});
