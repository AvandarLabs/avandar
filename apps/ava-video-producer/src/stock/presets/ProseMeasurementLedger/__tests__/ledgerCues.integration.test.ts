import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { mountInDom } from "../../OfflineLedger/__tests__/mountInDom";
import {
  type Box,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { getSentenceGlyphsFromInput } from "../getSentenceGlyphsFromInput";
import { METADATA } from "../ProseMeasurementLedger.metadata";
import { ProseSemanticRoles } from "../ProseSemanticRoles";
import {
  getCard,
  getCardTexts,
  getContent,
  getTexts,
  LEDGER_INPUTS,
  LEDGER_NAMES,
  ledgerStage,
  ROLE_NAMES,
} from "./ledgerStage";
import type { Shot } from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import type { Input } from "../ProseMeasurementLedger.schema";
import type { ProseSemanticRole } from "../ProseSemanticRoles";

const { drawShot, getMarkedInk, getMarkedBox, timingThemes } = ledgerStage;
const ROLES = ProseSemanticRoles.values;
/** The frames the default parts leave their sentence on. */
const DEFAULT_CUES: Record<ProseSemanticRole, number> = {
  subject: 53,
  qualifier: 63,
  value: 70,
  unit: 76,
  metric: 83,
  period: 92,
};

function _getSentence(input: Input): string {
  return input.fragments.map(prop("text")).join("");
}

/** The words that stand over each mark of a role, read by their places. */
function _getMarkedWords({
  role,
  ...shot
}: Shot<Input> & Readonly<{ input: Input; role: string }>): string {
  const marks = getMarkedInk({
    ...shot,
    name: "data-source-span",
    value: role,
  });
  return getSentenceGlyphsFromInput(shot.input)
    .filter(({ x, y, width }) => {
      return marks.some(({ left, right, top }) => {
        const center = x + width / 2;
        return center > left && center < right && top > y && top < y + 12;
      });
    })
    .map(prop("text"))
    .join("")
    .trim();
}

/** The first frame a role's card is seen on, in quarters. */
function _getCue({
  role,
  ...shot
}: Omit<Shot<Input>, "frame"> & Readonly<{ role: ProseSemanticRole }>) {
  return getQuarterFrames({ from: 50, to: 101 }).find((frame) => {
    return getCard({ ...shot, frame, role }) !== undefined;
  });
}

test("nothing shows before f12; the sentence, the title and fields stand by f28", () => {
  LEDGER_NAMES.forEach((name) => {
    const input = LEDGER_INPUTS[name];
    [0, 6, 11.75].forEach((frame) => {
      const shot = { frame, input };
      assert.deepEqual(getTexts(shot), [], `${name} f${frame}`);
      assert.deepEqual(getMarkedInk({ ...shot, name: "data-empty-field" }), []);
    });
    timingThemes.forEach((themeName) => {
      const shot = { frame: 28, input, themeName };
      const texts = getTexts(shot);
      const title = texts.filter(({ label }) => {
        return label === input.copy.result;
      });
      assert.ok(title.length > 0 && title[0].opacity >= 0.9, name);
      ROLES.forEach((role) => {
        const field = getMarkedInk({
          ...shot,
          name: "data-empty-field",
          value: role,
        });
        assert.ok(field.length > 0, `${name} ${role}`);
        assert.equal(getCard({ ...shot, role }), undefined, role);
      });
    });
  });
});

test("the sentence keeps every letter on every frame", () => {
  LEDGER_NAMES.forEach((name) => {
    const input = LEDGER_INPUTS[name];
    [28, 52, 56, 66, 72, 79, 86, 95, 113, 150].forEach((frame) => {
      const markup = drawShot({ frame, input });
      const run = markup.slice(markup.indexOf("data-source-glyph-run"));
      const letters = getSentenceGlyphsFromInput(input);
      letters.forEach(({ text, x, y }) => {
        if (text.trim() !== "") {
          assert.ok(
            run.includes(`<text x="${x}" y="${y}"`) &&
              run.includes(`>${text}</text>`),
            `${name} f${frame} ${text}`,
          );
        }
      });
    });
  });
});

test("marks stand under exactly the chosen letters, in reading order, f30-52", () => {
  (["default", "dense", "reordered", "connected", "longest"] as const).forEach(
    (name) => {
      const input = LEDGER_INPUTS[name];
      timingThemes.forEach((themeName) => {
        const before = { frame: 29.75, input, themeName };
        const marks = getMarkedInk({ ...before, name: "data-source-span" });
        assert.deepEqual(marks, [], name);
      });
      ROLES.forEach((role) => {
        const words = _getMarkedWords({ frame: 52, input, role });
        // A blank where the sentence turns to its next line has no mark.
        const content = getContent({ input, role }).replaceAll(" ", "");
        assert.equal(words.replaceAll(" ", ""), content, `${name} ${role}`);
      });
      const starts = input.fragments
        .filter(({ role }) => {
          return role !== "connector";
        })
        .map(({ role }) => {
          return getQuarterFrames({ from: 29, to: 53 }).find((frame) => {
            const mark = { name: "data-source-span", value: role };
            return getMarkedInk({ frame, input, ...mark }).length > 0;
          })!;
        });
      assert.equal(starts[0], 30, name);
      starts.slice(1).forEach((start, index) => {
        assert.ok(start > starts[index], `${name} ${starts.join(" ")}`);
      });
    },
  );
});

test("marks are solid at f52 and hidden ones change nothing else", () => {
  timingThemes.forEach((themeName) => {
    const input = LEDGER_INPUTS.default;
    const shot = { frame: 52, input, themeName };
    const settled = getMarkedInk({ ...shot, name: "data-source-span" });
    assert.ok(settled.length >= 6);
    settled.forEach(({ opacity }) => {
      assert.ok(opacity >= 0.9, themeName);
    });
    const later = getMarkedInk({
      ...shot,
      frame: 113,
      name: "data-source-span",
    });
    assert.deepEqual(later, settled, themeName);
  });
  const { default: input } = LEDGER_INPUTS;
  const hidden = { ...input, showSourceSpans: false };
  [52, 56, 66, 86, 113, 150].forEach((frame) => {
    const marks = getMarkedInk({
      ...{ frame, input: hidden },
      name: "data-source-span",
    });
    assert.deepEqual(marks, []);
    assert.deepEqual(
      getTexts({ frame, input: hidden }),
      getTexts({ frame, input }),
    );
    ROLES.forEach((role) => {
      assert.deepEqual(
        getCard({ frame, input: hidden, role }),
        getCard({ frame, input, role }),
      );
    });
  });
});

test("method and review state are two notes that come together at f114", () => {
  timingThemes.forEach((themeName) => {
    const input = LEDGER_INPUTS.default;
    [28, 60, 101, 113, 113.75].forEach((frame) => {
      const labels = getTexts({ frame, input, themeName }).map(prop("label"));
      assert.ok(!labels.includes("Rules") && !labels.includes("Needs review"));
      const notes = getMarkedInk({
        frame,
        input,
        themeName,
        name: "data-note",
      });
      assert.deepEqual(notes, [], `f${frame}`);
    });
    const [method, review] = ["method", "reviewState"].map((value) => {
      return getMarkedBox({
        ...{ frame: 114, input, themeName },
        name: "data-note",
        value,
      })!;
    });
    assert.ok(!isOverlapping(method, review));
    const texts = getTexts({ frame: 114, input, themeName });
    [
      { note: method, label: "Rules" },
      { note: review, label: "Needs review" },
    ].forEach(({ note, label }) => {
      const text = texts.find((seen) => {
        return seen.label === label;
      })!;
      assert.ok(text.opacity >= 0.9 && isInside(text, note), label);
    });
  });
  const getNotes = (input: Input) => {
    return getTexts({ frame: 114, input })
      .map(prop("label"))
      .filter((label) => {
        return /^(Rules|Model assisted|Reviewed|Needs review)$/u.test(label);
      });
  };
  assert.deepEqual(getNotes(LEDGER_INPUTS.changed), [
    "Model assisted",
    "Needs review",
  ]);
  assert.deepEqual(getNotes(LEDGER_INPUTS.minimum), [
    "Model assisted",
    "Reviewed",
  ]);
  const reviewed = {
    ...LEDGER_INPUTS.default,
    reviewState: "reviewed",
  } as const;
  assert.deepEqual(getNotes(reviewed), ["Rules", "Reviewed"]);
});

test("nothing changes from f101 to f113, nor from f114 until the loop fade", () => {
  timingThemes.forEach((themeName) => {
    LEDGER_NAMES.forEach((name) => {
      const shot = { input: LEDGER_INPUTS[name], themeName };
      const rest = drawShot({ ...shot, frame: 101 });
      assert.equal(drawShot({ ...shot, frame: 113 }), rest, themeName);
      const settled = drawShot({ ...shot, frame: 114 });
      [150, 167].forEach((frame) => {
        assert.equal(drawShot({ ...shot, frame }), settled, themeName);
      });
    });
  });
});

test("any order of frames in one mounted picture gives the same picture", async (context) => {
  const tree = mountInDom(context);
  const frames = [0, 12, 28, 35, 52, 55, 65, 72, 78, 85, 95, 113, 114, 150];
  const order = [...frames, ...[...frames].reverse(), 179, 42.5, 66.75, 30];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const input = LEDGER_INPUTS.default;
    const element = ledgerStage.makeElement({ frame, input });
    assert.equal(
      await tree.draw(element),
      await tree.drawFresh(element),
      `f${frame}`,
    );
  }, Promise.resolve());
});

test("the described beats follow each other and name the real cues", () => {
  const beats = METADATA.motionBeats;
  beats.slice(1).forEach(({ startFrame }, index) => {
    assert.equal(startFrame, beats[index].endFrame + 1);
  });
  assert.deepEqual(beats.map(prop("startFrame")), [12, 30, 53, 101, 114]);
});

test("the parts of the setup are in the picture before anybody sees them", () => {
  LEDGER_NAMES.forEach((name) => {
    const input = LEDGER_INPUTS[name];
    const [early, cue] = [0, 12].map((frame) => {
      const markup = ledgerStage.drawShot({ frame, input });
      return markup.match(/<(?:path|circle|rect|line|text)\b/gu) ?? [];
    });
    assert.ok(early.length > 3, name);
    assert.equal(early.length, cue.length, name);
  });
});
