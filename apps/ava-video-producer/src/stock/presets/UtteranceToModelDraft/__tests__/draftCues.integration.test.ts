import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { mountInDom } from "../../OfflineLedger/__tests__/mountInDom";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { METADATA } from "../UtteranceToModelDraft.metadata";
import {
  DRAFT_INPUTS,
  DRAFT_NAMES,
  draftStage,
  getCard,
  getCardTexts,
  getCopy,
  getItems,
  getTexts,
  getTimedItems,
} from "./draftStage";

const { drawShot, getMarkedInk, timingThemes } = draftStage;
const LINES = [
  "data-relation-arrow",
  "data-direction-head",
  "data-relation-hinge",
];

/** The items whose phrases are on their way. */
function listCopies(shot: Parameters<typeof getTexts>[0]): string[] {
  return getItems(shot.input ?? DRAFT_INPUTS.default)
    .filter(({ id }) => {
      return getCopy({ ...shot, id }) !== undefined;
    })
    .map(prop("id"));
}

test("nothing shows before f12; the sentence, the titles and the places stand by f28", () => {
  DRAFT_NAMES.forEach((name) => {
    const input = DRAFT_INPUTS[name];
    [0, 6, 11.75].forEach((frame) => {
      const shot = { frame, input };
      assert.deepEqual(getTexts(shot), [], `${name} f${frame}`);
      const places = getMarkedInk({ ...shot, name: "data-empty-place" });
      assert.deepEqual(places, [], `${name} f${frame}`);
    });
    timingThemes.forEach((themeName) => {
      const shot = { frame: 28, input, themeName };
      const texts = getTexts(shot);
      const { copy, sentenceParts } = input;
      [
        ...[copy.source, copy.example, copy.draft],
        ...sentenceParts.map(prop("text")),
      ].forEach((label) => {
        const seen = texts.find((text) => {
          return text.label === label;
        });
        const where = `${name} ${themeName} ${label}`;
        assert.ok(label.trim() === "" || seen, where);
        assert.ok((seen?.opacity ?? 1) >= 0.9, where);
      });
      getMarkedInk({ ...shot, name: "data-empty-place" }).forEach((ink) => {
        assert.ok(ink.opacity >= 0.9, `${name} ${themeName}`);
      });
    });
  });
});

test("no card, arrow, guide or review shows from f12 until the first phrase leaves", () => {
  DRAFT_NAMES.forEach((name) => {
    const input = DRAFT_INPUTS[name];
    timingThemes.forEach((themeName) => {
      [14, 38, 38.75].forEach((frame) => {
        const shot = { frame, input, themeName };
        const where = `${name} ${themeName} f${frame}`;
        [
          "data-model-item",
          "data-phrase-copy",
          "data-source-guide",
          "data-attribute-attachment",
          "data-review",
          "data-acceptance",
          ...LINES,
        ].forEach((mark) => {
          assert.deepEqual(getMarkedInk({ ...shot, name: mark }), [], where);
        });
        const { copy, review, sentenceParts } = input;
        assert.deepEqual(
          getTexts(shot)
            .map(prop("label"))
            .filter((label) => {
              return label.trim() !== "";
            })
            .sort(),
          [
            ...[copy.source, copy.example, copy.draft],
            ...sentenceParts.map(prop("text")),
          ]
            .filter((label) => {
              return label.trim() !== "";
            })
            .sort(),
          `${where} ${review.note}`,
        );
      });
    });
  });
});

test("each card takes its phrase's place whole at f56, f76, f99 and f121", () => {
  DRAFT_NAMES.forEach((name) => {
    const input = DRAFT_INPUTS[name];
    timingThemes.forEach((themeName) => {
      getTimedItems(input).forEach(({ id, label, land }) => {
        const where = `${name} ${themeName} ${id}`;
        const before = { frame: land - 0.25, input, themeName, id };
        const after = { ...before, frame: land };
        assert.equal(getCard(before), undefined, where);
        assert.ok(getCopy(before), `${where} has a gap`);
        assert.equal(getCopy(after), undefined, `${where} is there twice`);
        const texts = getCardTexts(after);
        assert.deepEqual(texts.map(prop("label")).slice(1), [label], where);
        texts.forEach(({ opacity }) => {
          assert.ok(opacity >= 0.9, where);
        });
        getMarkedInk({ ...after, name: "data-model-item", value: id }).forEach(
          ({ opacity }) => {
            assert.ok(opacity >= 0.9, where);
          },
        );
        const isEmpty = (frame: number) => {
          const place = { name: "data-empty-place", value: id };
          return getMarkedInk({ frame, input, themeName, ...place }).length > 0;
        };
        assert.equal(isEmpty(land), false, where);
        assert.equal(isEmpty(land - 0.25), land !== 121, where);
      });
    });
  });
});

test("only one phrase is on its way, and in its own time", () => {
  const getOwn = ({
    name,
    frame,
  }: Readonly<{ name: keyof typeof DRAFT_INPUTS; frame: number }>) => {
    return getTimedItems(DRAFT_INPUTS[name])
      .filter(({ cue, land }) => {
        return frame >= cue && frame < land;
      })
      .map(prop("id"));
  };
  (["default", "changed", "reversedStacked", "secondOwner"] as const).forEach(
    (name) => {
      getQuarterFrames({ from: 38, to: 131 }).forEach((frame) => {
        const copies = listCopies({ frame, input: DRAFT_INPUTS[name] });
        assert.deepEqual(copies, getOwn({ name, frame }), `${name} f${frame}`);
      });
    },
  );
  timingThemes.forEach((themeName) => {
    DRAFT_NAMES.forEach((name) => {
      const input = DRAFT_INPUTS[name];
      getTimedItems(input).forEach(({ cue, land }) => {
        [cue - 0.25, cue, cue + 3, land - 1, land].forEach((frame) => {
          const copies = listCopies({ frame, input, themeName });
          const own = getOwn({ name, frame });
          assert.deepEqual(copies, own, `${name} ${themeName} f${frame}`);
        });
      });
    });
  });
});

test("the reviewer, the note and the state stand whole at f131 and not before", () => {
  timingThemes.forEach((themeName) => {
    DRAFT_NAMES.forEach((name) => {
      const input = DRAFT_INPUTS[name];
      const { review, copy } = input;
      const isAccepted = review.outcome === "accept";
      const where = `${name} ${themeName}`;
      [105, 130, 130.75].forEach((frame) => {
        const shot = { frame, input, themeName };
        assert.deepEqual(
          getMarkedInk({ ...shot, name: "data-acceptance" }),
          [],
        );
        const low = getTexts(shot).filter(({ top }) => {
          return top > 495;
        });
        assert.deepEqual(low, [], `${where} f${frame}`);
      });
      const shot = { frame: 131, input, themeName };
      const low = getTexts(shot).filter(({ top }) => {
        return top > 495;
      });
      assert.deepEqual(
        low.map(prop("label")),
        [
          review.reviewerLabel,
          review.note,
          isAccepted ? copy.accepted : copy.pending,
        ],
        where,
      );
      low.forEach(({ opacity }) => {
        assert.ok(opacity >= 0.9, where);
      });
      const mark = getMarkedInk({ ...shot, name: "data-acceptance" });
      assert.equal(mark.length > 0, isAccepted, where);
      mark.forEach(({ opacity }) => {
        assert.ok(opacity >= 0.9, where);
      });
    });
  });
});

test("nothing changes from f131 until the loop fade, nor while there is no attribute", () => {
  timingThemes.forEach((themeName) => {
    DRAFT_NAMES.forEach((name) => {
      const shot = { input: DRAFT_INPUTS[name], themeName };
      const settled = drawShot({ ...shot, frame: 131 });
      [150, 167].forEach((frame) => {
        assert.equal(drawShot({ ...shot, frame }), settled, themeName);
      });
      if (shot.input.draft.attributes.length === 0) {
        const rest = drawShot({ ...shot, frame: 107 });
        assert.equal(drawShot({ ...shot, frame: 130 }), rest, themeName);
      }
    });
  });
});

test("the sentence keeps every letter in its place on every frame", () => {
  DRAFT_NAMES.forEach((name) => {
    const input = DRAFT_INPUTS[name];
    (["classic", "avandar", "figtree-studio"] as const).forEach((themeName) => {
      const getSentence = (frame: number) => {
        const markup = drawShot({ frame, input, themeName });
        const start = markup.indexOf("data-source-backing");
        const sentence = markup.slice(start, markup.indexOf("</g></g>", start));
        return sentence.match(/<text[^>]*>|>[^<]+</gu) ?? [];
      };
      const settled = getSentence(150);
      assert.ok(settled.length >= input.sentenceParts.length, name);
      [12, 28, 45, 56, 65, 76, 90, 99, 115, 121, 131, 165].forEach((frame) => {
        const where = `${name} ${themeName} f${frame}`;
        assert.deepEqual(getSentence(frame), settled, where);
      });
    });
  });
});

test("any order of frames in one mounted picture gives the same picture", async (context) => {
  const tree = mountInDom(context);
  const frames = [0, 12, 28, 38, 45, 56, 66, 76, 90, 99, 103, 115, 126, 131];
  const order = [...frames, ...[...frames].reverse(), 179, 42.5, 98.75, 30];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const input = DRAFT_INPUTS.changedAcross;
    const element = draftStage.makeElement({ frame, input });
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
  assert.deepEqual(beats.map(prop("startFrame")), [12, 39, 79, 108, 131]);
});

test("the parts of the setup are in the picture before anybody sees them", () => {
  DRAFT_NAMES.forEach((name) => {
    const input = DRAFT_INPUTS[name];
    const [early, cue] = [0, 12].map((frame) => {
      const markup = drawShot({ frame, input });
      return markup.match(/<(?:path|circle|rect|line|text)\b/gu) ?? [];
    });
    assert.ok(early.length > 3, name);
    assert.equal(early.length, cue.length, name);
  });
});
