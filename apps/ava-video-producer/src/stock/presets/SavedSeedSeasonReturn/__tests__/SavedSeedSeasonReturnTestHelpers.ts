/** Physical choreography and authored-contract regression assertions. */
import assert from "node:assert/strict";
import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SvgAttributes } from "../../../../../tests/helpers/SvgAttributes";
import { SavedSeedSeasonReturn } from ".././SavedSeedSeasonReturn";
import { defaultInput, fixtures } from ".././SavedSeedSeasonReturn.fixtures";
import { type Input } from ".././SavedSeedSeasonReturn.schema";

/**
 * Rendered markup with each marked sketch-aware shape read as one element.
 * `SketchedShape` draws its plain shape inside a group that carries the
 * shape's markers (`data-*`, `aria-label`, `transform`), so the group's
 * attributes move onto the shape these assertions read.
 */
function _joinMarkedShapes(markup: string): string {
  return markup.replace(
    /<g((?:\s+(?:data-[\w-]+|aria-label|transform)="[^"]*")+)><(path|line|circle|rect|ellipse)\b([^>]*)><\/\2><\/g>/g,
    "<$2$1$3></$2>",
  );
}

/** Render available to saved seed season return tests. */
function _render({
  frame,
  input = defaultInput,
}: Readonly<{ frame: number; input?: Input }>): string {
  return _joinMarkedShapes(
    renderToStaticMarkup(
      createElement(SavedSeedSeasonReturn, {
        frame,
        input,
        accent: "#67e8c2",
        id: "packet20",
      }),
    ),
  );
}

/** Visible available to saved seed season return tests. */
function _visible({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): string[] {
  return [
    input.evidenceLabel,
    input.crop.label,
    input.cultivator.label,
    ...(frame < 24
      ? []
      : [input.cultivator.choiceLabel, input.balanceLabels.currentUse]),
    frame < 49
      ? input.seasons.harvestLabel
      : frame < 101
        ? input.seasons.storageLabel
        : input.seasons.plantingLabel,
    frame < 144 ? input.balanceLabels.reserved : input.balanceLabels.remaining,
    input.balanceLabels.storageLoss,
    input.balanceLabels.sown,
  ];
}

/** Escape available to saved seed season return tests. */
function _escape(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/** Excluded text fields available to saved seed season return tests. */
const EXCLUDED_TEXT_FIELDS: string[] = ["symbol", "mode"];

/** Lid available to saved seed season return tests. */
function _lid({ frame, input }: { frame: number; input: Input }): number {
  return SvgAttributes.getNumberFromMarkup({
    attributes: SvgAttributes.fromMarker({
      markup: _render({ frame: frame, input: input }),
      marker: "jar-lid",
    }),
    name: "y",
  });
}

/** Loss inputs available to saved seed season return tests. */
function _lossInputs(): Input[] {
  return [
    ...fixtures.map(prop("input")),
    {
      ...defaultInput,
      crop: {
        ...defaultInput.crop,
        harvestQuantity: 8.03,
        reservedQuantity: 8.03,
        storageLossQuantity: 8.03,
        sownQuantity: 0,
      },
    },
  ];
}

/** An input and the amounts that its places end up with. */
type CaptionCase = {
  input: Input;
  current: string;
  /** What is in the jar before the seed for sowing is taken out. */
  reserve: string;
  remaining: string;
  loss: string;
  sown: string;
};

/** Caption cases available to saved seed season return tests. */
const captionCases: CaptionCase[] = [
  {
    input: defaultInput,
    current: "8",
    reserve: "3",
    remaining: "1",
    loss: "1",
    sown: "2",
  },
  {
    input: fixtures[1].input,
    current: "0.01",
    reserve: "0",
    remaining: "0",
    loss: "0",
    sown: "0",
  },
  {
    input: fixtures[3].input,
    current: "5.02",
    reserve: "3",
    remaining: "0.5",
    loss: "0.01",
    sown: "2.5",
  },
  {
    input: fixtures[5].input,
    current: "8",
    reserve: "0",
    remaining: "0",
    loss: "4",
    sown: "0",
  },
  {
    input: fixtures[6].input,
    current: "8",
    reserve: "3",
    remaining: "3",
    loss: "1",
    sown: "0",
  },
  {
    input: {
      ...defaultInput,
      crop: {
        ...defaultInput.crop,
        harvestQuantity: 8.03,
        reservedQuantity: 7.02,
        storageLossQuantity: 1.01,
        sownQuantity: 0.01,
      },
    },
    current: "1.01",
    reserve: "6.01",
    remaining: "6",
    loss: "1.01",
    sown: "0.01",
  },
];

/** Asserts what each place says before, during and after the sowing. */
function _assertBalanceCaptions({
  value,
  frame,
}: {
  value: CaptionCase;
  frame: number;
}): void {
  const input = { ...value.input, showQuantities: true };
  const { balanceLabels, crop } = input;
  const markup = _render({ frame, input });
  const hasSowing = crop.sownQuantity > 0;
  const expected = {
    used: [value.current, balanceLabels.currentUse],
    stored: [
      hasSowing && frame < 124 ? value.reserve : value.remaining,
      frame < 144 ? balanceLabels.reserved : balanceLabels.remaining,
    ],
    lost: [value.loss, balanceLabels.storageLoss],
    sown: [frame < 144 ? undefined : value.sown, balanceLabels.sown],
  };
  Object.entries(expected).forEach(([place, [amount, name]]) => {
    const [, labels] = markup.match(
      new RegExp(`<g data-place-labels="${place}">(.*?)</g>`),
    )!;
    const texts = [...labels.matchAll(/<text aria-label="([^"]*)"/g)].map(
      ([, text]) => {
        return text;
      },
    );
    assert.deepEqual(
      texts,
      amount === undefined ? [name] : [`${amount} ${crop.unitLabel}`, name],
      `${place} at ${frame}`,
    );
  });
  _assertSownArrivalCaption({ markup, input, frame });
}
export {
  _render,
  _visible,
  _escape,
  EXCLUDED_TEXT_FIELDS as excludedTextFields,
  _lid,
  _lossInputs,
  captionCases,
  _assertBalanceCaptions,
};
export type { CaptionCase };

/** Checks the final caption changes at the whole-band sowing arrival. */
function _assertSownArrivalCaption({
  markup,
  input,
  frame,
}: Readonly<{ markup: string; input: Input; frame: number }>): void {
  if (input.crop.sownQuantity > 0) {
    // Before its own pick up the seed for sowing is part of the kept seed.
    const isApart = markup.includes("data-seed-sown=");
    const sown = isApart
      ? SvgAttributes.fromMarker({ markup, marker: "seed-sown" })
      : "";
    assert.equal(isApart, frame >= 124);
    const arrived =
      isApart &&
      SvgAttributes.getNumberFromMarkup({ attributes: sown, name: "x" }) ===
        518 &&
      SvgAttributes.getNumberFromMarkup({ attributes: sown, name: "y" }) ===
        331;
    assert.equal(
      arrived,
      frame >= 144,
      "final caption and actual whole-band arrival agree",
    );
  }
}
