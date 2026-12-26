import assert from "node:assert/strict";
import test from "node:test";
import {
  getWordContrastsFromMarkup,
  listFaintWords,
} from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  isInside,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getMarkupWithoutHandDrawnLines } from "../../SpatialGridBinning/__tests__/listStruckWords";
import {
  getMarkedBox,
  getMarkedInk,
  getShare,
  SEED_PLACES,
  SHARE_MARKERS,
  type SeedPlace,
} from "./seedReadings";
import {
  drawSeed,
  getSeedThemes,
  SEED_INPUT_NAMES,
  SEED_INPUTS,
  seedStage,
  type SeedInputName,
} from "./seedStage";

const { getTheme, paintThemes } = seedStage;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };
/** Every scene, and the middle of every way. */
const FRAMES = [14, 24, 36, 60, 74, 87, 100, 114, 124, 134, 150];
/** The places the kept seed ends in, in the order they stand in. */
const KEPT_PLACES = ["stored", "sown", "lost"] as const;

function _getKeptHundredths(name: SeedInputName): Record<SeedPlace, number> {
  const { crop } = SEED_INPUTS[name];
  const read = (quantity: number) => {
    return Math.round(quantity * 100);
  };
  const [harvest, reserve, lost, sown] = [
    crop.harvestQuantity,
    crop.reservedQuantity,
    crop.storageLossQuantity,
    crop.sownQuantity,
  ].map(read);
  return {
    used: harvest - reserve,
    stored: reserve - lost - sown,
    lost,
    sown,
  };
}

/** The first fill a frame paints under a mark, and any texture on it. */
function _getPaint({
  markup,
  name,
  value,
}: Parameters<typeof getMarkedInk>[0]): { color: string; texture: string[] } {
  const [{ color }, ...others] = getMarkedInk({ markup, name, value });
  const texture = others
    .map((ink) => {
      return ink.color;
    })
    .filter((other) => {
      return other !== color;
    });
  return { color, texture: [...new Set(texture)] };
}

SEED_INPUT_NAMES.forEach((name) => {
  test(`words are on the stage and run into nothing: ${name}`, () => {
    const input = SEED_INPUTS[name];
    getSeedThemes({ name, themes: paintThemes }).forEach((themeName) => {
      FRAMES.forEach((frame) => {
        const markup = drawSeed({ frame, input, themeName });
        const clashes = listWordClashes({
          markup: getMarkupWithoutHandDrawnLines(markup),
        });
        assert.deepEqual(clashes, [], `${themeName} f${frame}`);
      });
    });
  });

  test(`everything painted is on the stage: ${name}`, () => {
    const input = SEED_INPUTS[name];
    getSeedThemes({ name, themes: paintThemes }).forEach((themeName) => {
      FRAMES.forEach((frame) => {
        const markup = drawSeed({ frame, input, themeName });
        getPaintedInkFromMarkup(markup).forEach((ink) => {
          assert.ok(isInside(ink, STAGE), `${themeName} f${frame}`);
        });
      });
    });
  });
});

test("the header ends over the heads of the people", () => {
  (["largest", "dense", "changed"] as const).forEach((name) => {
    const input = SEED_INPUTS[name];
    getSeedThemes({ name, themes: paintThemes }).forEach((themeName) => {
      FRAMES.forEach((frame) => {
        const markup = drawSeed({ frame, input, themeName });
        const head = getMarkedBox({ markup, name: "data-cultivator" })!.top;
        getWordsFromMarkup(markup)
          .filter((word) => {
            return word.top < head;
          })
          .forEach((word) => {
            const where = `${name} ${themeName} f${frame} ${word.label}`;
            assert.ok(word.bottom <= head, `${where} ${word.bottom}`);
          });
      });
    });
  });
});

test("no word is written twice in one frame before the bar splits the 4", () => {
  SEED_INPUT_NAMES.forEach((name) => {
    const input = SEED_INPUTS[name];
    FRAMES.slice(0, -1).forEach((frame) => {
      const labels = getWordsFromMarkup(drawSeed({ frame, input }))
        .map(({ label }) => {
          return label;
        })
        .filter((label) => {
          return /[a-z]{4}/i.test(label) && !/\d/.test(label);
        });
      assert.deepEqual(labels, [...new Set(labels)], `${name} f${frame}`);
    });
  });
});

test("words can be read on what they stand on, in light themes too", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "largest", "minimum"] as const).forEach((name) => {
      FRAMES.forEach((frame) => {
        const markup = drawSeed({
          frame,
          themeName,
          input: SEED_INPUTS[name],
        });
        const where = `${themeName} ${name} f${frame}`;
        assert.deepEqual(listFaintWords({ markup, ground }), [], where);
      });
    });
  });
});

test("the share for use steps back once the reserve is taken", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const markup = drawSeed({ frame: 48, themeName });
    const [used, stored] = (["used", "stored"] as const).map((place) => {
      const [{ color, opacity }] = getMarkedInk({
        markup,
        name: SHARE_MARKERS[place],
      });
      return getPaintedContrast({ fill: color, opacity, ground });
    });
    assert.ok(used < stored / 2, `${themeName} ${used} ${stored}`);
    assert.ok(used > 1.5, `${themeName} the used share is gone: ${used}`);
  });
});

test("the name of a place is quiet until the place holds seed", () => {
  const { ground } = getTheme("classic").semantic.color;
  const { balanceLabels } = SEED_INPUTS.default;
  const read = ({ frame, name }: { frame: number; name: string }) => {
    return getWordContrastsFromMarkup({
      markup: drawSeed({ frame }),
      ground,
    }).find(({ label }) => {
      return label === name;
    })!.contrast;
  };
  (
    [
      [balanceLabels.reserved, 24, 48],
      [balanceLabels.storageLoss, 48, 100],
      [balanceLabels.sown, 100, 144],
    ] as const
  ).forEach(([name, before, after]) => {
    assert.ok(
      read({ frame: before, name }) < read({ frame: after, name }),
      name,
    );
  });
});

test("a share is drawn as wide as its amount, also for 0.01", () => {
  SEED_INPUT_NAMES.forEach((name) => {
    const amounts = _getKeptHundredths(name);
    const harvest = SEED_PLACES.reduce((sum, place) => {
      return sum + amounts[place];
    }, 0);
    const markup = drawSeed({ frame: 150, input: SEED_INPUTS[name] });
    SEED_PLACES.forEach((place) => {
      const share = getShare({ markup, place });
      const width = share ? share.right - share.left : 0;
      const expected = (amounts[place] * 180) / harvest;
      assert.ok(Math.abs(width - expected) < 1e-9, `${name} ${place}`);
    });
  });
});

test("the bar splits the reserve into its true shares", () => {
  SEED_INPUT_NAMES.forEach((name) => {
    const amounts = _getKeptHundredths(name);
    const reserve = amounts.stored + amounts.lost + amounts.sown;
    const markup = drawSeed({ frame: 150, input: SEED_INPUTS[name] });
    const widths = KEPT_PLACES.map((place) => {
      const [tag] =
        markup.match(
          new RegExp(`<rect[^>]* data-split-share="${place}"[^>]*>`),
        ) ?? [];
      return tag ? Number(tag.match(/ width="([^"]*)"/)![1]) : 0;
    });
    const total = widths.reduce((sum, width) => {
      return sum + width;
    }, 0);
    if (reserve === 0) {
      assert.equal(total, 0, `${name} has nothing to split`);
      return;
    }
    assert.ok(total > 600, `${name} ${total}`);
    KEPT_PLACES.forEach((place, index) => {
      const part = (amounts[place] / reserve) * total;
      assert.ok(Math.abs(widths[index] - part) < 1e-9, `${name} ${place}`);
    });
  });
});

test("the bar and the names repeat the color and the texture of each share", () => {
  INK_THEMES.forEach((themeName) => {
    const markup = drawSeed({ frame: 150, themeName });
    const paints = KEPT_PLACES.map((place) => {
      const share = _getPaint({ markup, name: SHARE_MARKERS[place] });
      ["data-split-share", "data-place-swatch"].forEach((name) => {
        assert.deepEqual(
          _getPaint({ markup, name, value: place }),
          share,
          `${themeName} ${place} ${name}`,
        );
      });
      return share;
    });
    assert.equal(paints[0].texture.length, 0, themeName);
    assert.ok(paints[1].texture.length > 0, themeName);
    assert.ok(paints[2].texture.length > 0, themeName);
  });
});

test("the pattern of a share stays on its seed in every theme", () => {
  paintThemes.forEach((themeName) => {
    (["default", "tinySowing", "decimal"] as const).forEach((name) => {
      const input = SEED_INPUTS[name];
      const markup = drawSeed({ frame: 150, input, themeName });
      const amounts = _getKeptHundredths(name);
      (["lost", "sown"] as const)
        .filter((place) => {
          return amounts[place] > 0;
        })
        .flatMap((place) => {
          return [
            { name: SHARE_MARKERS[place] },
            { name: "data-split-share", value: place },
            { name: "data-place-swatch", value: place },
          ];
        })
        .forEach((mark) => {
          const [seed, ...pattern] = getMarkedInk({ markup, ...mark });
          pattern.forEach((line) => {
            const where = `${name} ${themeName} ${JSON.stringify(mark)}`;
            assert.ok(isInside(line, seed), where);
          });
        });
    });
  });
});

test("usual words keep their usual size", () => {
  const markup = drawSeed({ frame: 150 });
  const { balanceLabels, cultivator, seasons, crop } = SEED_INPUTS.default;
  const getSize = (label: string) => {
    const [tag] = markup.match(
      new RegExp(`<text[^>]*aria-label="${label}"[^>]*>`),
    )!;
    return Number(tag.match(/font-size="([\d.]+)/)![1]);
  };
  assert.deepEqual(
    [
      seasons.plantingLabel,
      "8 kg",
      crop.label,
      cultivator.choiceLabel,
      balanceLabels.currentUse,
      balanceLabels.remaining,
      balanceLabels.storageLoss,
      balanceLabels.sown,
    ].map(getSize),
    [20, 20, 16, 16, 14, 14, 14, 14],
  );
});
