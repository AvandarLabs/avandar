import assert from "node:assert/strict";
import test from "node:test";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getUnion,
  isInside,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  BUILT_IN_THEMES,
  DRAFT_INPUTS,
  DRAFT_NAMES,
  draftStage,
  getCard,
  getCardTexts,
  getItems,
  getTexts,
  listDraftClashes,
} from "./draftStage";
import { propNotEq } from "@avandar/utils";

const { drawShot, getMarkedInk, getMarkedBox, getTheme, paintThemes } =
  draftStage;
const STAGE = { left: 24, top: 16, right: 940, bottom: 594 };
const HELD = 150;

function _getMiddle({ left, top, right, bottom }: Box) {
  return { x: (left + right) / 2, y: (top + bottom) / 2 };
}

test("the relation word stands on the middle of its line in both layouts", () => {
  DRAFT_NAMES.forEach((name) => {
    const input = DRAFT_INPUTS[name];
    const isStacked = input.modelLayout === "stacked";
    const [{ id }] = input.draft.relationships;
    paintThemes.forEach((themeName) => {
      const shot = { frame: HELD, input, themeName };
      const line = getMarkedBox({ ...shot, name: "data-relation-arrow" })!;
      const [, label] = getCardTexts({ ...shot, id });
      const where = `${name} ${themeName}`;
      const [words, stroke] = [_getMiddle(label), _getMiddle(line)];
      const offset = isStacked ? words.y - stroke.y : words.x - stroke.x;
      // Letters further apart shift a word by half of that, and a role on two
      // lines leaves its label less room over the line.
      const most = BUILT_IN_THEMES.includes(themeName) ? 3 : 11;
      assert.ok(Math.abs(offset) <= most, `${where} ${offset}`);
      const place = getCard({ ...shot, id })!;
      const across = isStacked
        ? getMarkedBox({ ...shot, name: "data-relation-hinge" })!
        : line;
      const height = _getMiddle(across).y - _getMiddle(place).y;
      assert.ok(Math.abs(height) <= 1.6, `${where} ${height}`);
    });
  });
});

test("no line of the draft touches a word or a card it does not lead to", () => {
  DRAFT_NAMES.forEach((name) => {
    const input = DRAFT_INPUTS[name];
    const [relation] = input.draft.relationships;
    paintThemes.forEach((themeName) => {
      const shot = { frame: HELD, input, themeName };
      const arrow = [
        "data-relation-arrow",
        "data-direction-head",
        "data-relation-hinge",
      ].flatMap((mark) => {
        return getMarkedInk({ ...shot, name: mark });
      });
      const attribute = getMarkedInk({
        ...shot,
        name: "data-attribute-attachment",
      });
      const where = `${name} ${themeName}`;
      arrow.forEach((line) => {
        attribute.forEach((other) => {
          assert.ok(!isOverlapping(line, other), `${where} two lines`);
        });
        input.draft.attributes.forEach(({ id }) => {
          const card = getCard({ ...shot, id })!;
          assert.ok(!isOverlapping(line, card), `${where} attribute`);
        });
      });
      attribute.forEach((line) => {
        const card = getCard({ ...shot, id: relation.id })!;
        assert.ok(!isOverlapping(line, card), `${where} relation`);
      });
      assert.equal(attribute.length > 0, input.draft.attributes.length > 0);
    });
  });
});

test("the attribute's line runs from its owner to its own card", () => {
  (
    [
      "dense",
      "changed",
      "denseStacked",
      "changedAcross",
      "secondOwner",
      "secondOwnerStacked",
    ] as const
  ).forEach((name) => {
    const input = DRAFT_INPUTS[name];
    const [{ id, entityId }] = input.draft.attributes;
    const shot = { frame: HELD, input };
    const line = getMarkedBox({
      ...shot,
      name: "data-attribute-attachment",
      value: entityId,
    })!;
    input.draft.entities.forEach((entity) => {
      const card = getCard({ ...shot, id: entity.id })!;
      assert.equal(isOverlapping(line, card), entity.id === entityId, name);
    });
    assert.ok(isOverlapping(line, getCard({ ...shot, id })!), name);
  });
});

test("all cards stand apart on the stage and hold their own words", () => {
  DRAFT_NAMES.forEach((name) => {
    const input = DRAFT_INPUTS[name];
    paintThemes.forEach((themeName) => {
      const shot = { frame: HELD, input, themeName };
      const cards = getItems(input).map(({ id, label }) => {
        const card = getCard({ ...shot, id })!;
        const texts = getCardTexts({ ...shot, id });
        const where = `${name} ${themeName} ${id}`;
        assert.equal(texts.length, 2, where);
        assert.equal(texts[1].label, label, where);
        texts.forEach((text) => {
          assert.ok(isInside(text, card), `${where} ${text.label}`);
        });
        assert.ok(isInside(card, STAGE) || card.right < 948, where);
        return card;
      });
      cards.forEach((card, index) => {
        cards.slice(index + 1).forEach((other) => {
          assert.ok(!isOverlapping(card, other), `${name} ${themeName}`);
        });
      });
    });
  });
});

DRAFT_NAMES.forEach((name) => {
  test(`no words run into words, lines or edges: ${name}`, () => {
    const input = DRAFT_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [36, HELD].forEach((frame) => {
        const clashes = listDraftClashes({ frame, input, themeName });
        assert.deepEqual(clashes, [], `${name} ${themeName} f${frame}`);
      });
      getTexts({ frame: HELD, input, themeName }).forEach((text) => {
        assert.ok(isInside(text, STAGE), `${name} ${themeName} ${text.label}`);
      });
    });
  });
});

test("the parts of the sentence stand side by side, however wide the letters", () => {
  DRAFT_NAMES.forEach((name) => {
    const input = DRAFT_INPUTS[name];
    paintThemes.forEach((themeName) => {
      const pieces = getTexts({ frame: 36, input, themeName }).filter(
        ({ top, bottom }) => {
          return top > 98 && bottom < 200;
        },
      );
      pieces.forEach((piece, index) => {
        pieces.slice(index + 1).forEach((other) => {
          const across =
            Math.min(piece.right, other.right) -
            Math.max(piece.left, other.left);
          const down =
            Math.min(piece.bottom, other.bottom) -
            Math.max(piece.top, other.top);
          const where = `${name} ${themeName} "${piece.label}" ${across}`;
          assert.ok(across <= 0.5 || down <= 0, where);
        });
      });
    });
  });
});

test("every word is readable on its own ground in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "changed", "dense"] as const).forEach((name) => {
      [36, HELD].forEach((frame) => {
        const markup = drawShot({
          ...{ frame, themeName },
          input: DRAFT_INPUTS[name],
        });
        const faint = listFaintWords({ markup, ground });
        assert.deepEqual(faint, [], `${name} ${themeName} f${frame}`);
      });
    });
  });
});

test("every phrase that becomes a card has its own line under it", () => {
  DRAFT_NAMES.forEach((name) => {
    const input = DRAFT_INPUTS[name];
    BUILT_IN_THEMES.concat("widest-tracking-classic").forEach((themeName) => {
      const lines = getItems(input).map(({ partId }) => {
        return getMarkedBox({
          ...{ frame: 38, input, themeName },
          name: "data-phrase-underline",
          value: partId,
        })!;
      });
      lines.forEach((line, index) => {
        const where = `${name} ${themeName} ${index}`;
        assert.ok(line.right - line.left >= 3, where);
        lines.slice(index + 1).forEach((other) => {
          const isApart =
            line.right <= other.left - 2 ||
            other.right <= line.left - 2 ||
            Math.abs(line.top - other.top) > 10;
          assert.ok(isApart, where);
        });
      });
    });
  });
});

test("both cards and the relation word have an empty place before they come", () => {
  DRAFT_NAMES.forEach((name) => {
    const input = DRAFT_INPUTS[name];
    BUILT_IN_THEMES.forEach((themeName) => {
      const shot = { frame: 36, input, themeName };
      const { entities, relationships, attributes } = input.draft;
      [...entities, ...relationships].forEach(({ id }) => {
        const place = getMarkedBox({
          ...shot,
          name: "data-empty-place",
          value: id,
        })!;
        const card = getCard({ frame: HELD, input, themeName, id })!;
        assert.deepEqual(
          [place.left, place.top, place.right, place.bottom],
          [card.left, card.top, card.right, card.bottom],
          `${name} ${id}`,
        );
        const held = { ...shot, frame: HELD };
        assert.deepEqual(
          getMarkedInk({ ...held, name: "data-empty-place" }),
          [],
        );
      });
      assert.equal(
        attributes.some(({ id }) => {
          return getMarkedBox({ ...shot, name: "data-empty-place", value: id });
        }),
        false,
      );
    });
  });
});

test("guides and empty places can be seen and stay behind a card's outline", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const input = DRAFT_INPUTS.default;
    const getContrast = ({
      name,
      frame,
    }: Readonly<{ name: string; frame: number }>) => {
      const ink = getMarkedInk({ frame, input, themeName, name });
      assert.ok(ink.length > 0, `${themeName} ${name}`);
      return ink
        .filter(({ left, right, top, bottom }) => {
          return right - left < 6 || bottom - top < 6 || name.includes("guide");
        })
        .map(({ color: fill, opacity }) => {
          return getPaintedContrast({ fill, opacity, ground });
        });
    };
    const guides = getContrast({ name: "data-source-guide", frame: HELD });
    const places = getContrast({ name: "data-empty-place", frame: 36 });
    const outline = Math.max(
      ...getContrast({ name: "data-model-item", frame: HELD }),
    );
    [...guides, ...places].forEach((contrast) => {
      assert.ok(contrast >= 1.45, `${themeName} ${contrast}`);
      assert.ok(contrast <= Math.max(outline, 1.55) + 0.05, themeName);
    });
    if (BUILT_IN_THEMES.includes(themeName)) {
      assert.ok(Math.min(...guides) >= 3, `${themeName} ${guides.join(" ")}`);
    }
  });
});

test("a guide leads from under its phrase to its own card and past all others", () => {
  DRAFT_NAMES.forEach((name) => {
    const input = DRAFT_INPUTS[name];
    BUILT_IN_THEMES.concat("thickest-lines", "wildest-lines").forEach(
      (themeName) => {
        const shot = { frame: HELD, input, themeName };
        getItems(input).forEach(({ id }) => {
          const guide = getMarkedInk({
            ...shot,
            name: "data-source-guide",
            value: id,
          });
          assert.equal(guide.length > 0, input.showSourceGuides, name);
          if (guide.length === 0) {
            return;
          }
          const lowest = getUnion(guide)!;
          const own = getCard({ ...shot, id })!;
          assert.ok(lowest.bottom >= own.top - 1.6, `${name} ${id}`);
          const others = getItems(input).filter(propNotEq("id", id));
          guide.forEach((stretch) => {
            others.forEach((other) => {
              const card = getCard({ ...shot, id: other.id })!;
              const where = `${name} ${themeName} ${id} on ${other.id}`;
              assert.ok(!isOverlapping(stretch, card), where);
            });
            getTexts(shot).forEach((text) => {
              const where = `${name} ${themeName} ${id} on ${text.label}`;
              assert.ok(!isOverlapping(stretch, text), where);
            });
          });
        });
      },
    );
  });
});

test("a guide is one line from its phrase to its card where the title lets it", () => {
  (["default", "minimum", "reversed", "longWords"] as const).forEach((name) => {
    const input = DRAFT_INPUTS[name];
    BUILT_IN_THEMES.forEach((themeName) => {
      const markup = drawShot({ frame: HELD, input, themeName });
      const { entities, relationships } = input.draft;
      [...entities, ...relationships].forEach(({ id }) => {
        const [, guide] = markup.match(
          new RegExp(`data-source-guide="${id}"[^>]*>(.*?)</g>`, "u"),
        )!;
        const starts = guide.match(/ d="M/gu) ?? [];
        assert.equal(starts.length, 1, `${name} ${themeName} ${id}`);
      });
    });
  });
});

test("the cards do not all come at once", () => {
  DRAFT_NAMES.forEach((name) => {
    const input = DRAFT_INPUTS[name];
    const cues = getItems(input).map(({ id }) => {
      return getQuarterFrames({ from: 39, to: 135 }).find((frame) => {
        return getCard({ frame, input, id }) !== undefined;
      })!;
    });
    cues.slice(1).forEach((cue, index) => {
      assert.ok(cue - cues[index] >= 8, `${name} ${cues.join(" ")}`);
    });
  });
});
