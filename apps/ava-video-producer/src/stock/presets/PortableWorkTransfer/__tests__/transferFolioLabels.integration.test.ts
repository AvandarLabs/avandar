/** Each name and ID is on the folio once while its cover closes and opens. */
import assert from "node:assert/strict";
import test from "node:test";
import { getTransferScheduleFromMotion } from "../getTransferScheduleFromMotion";
import { TRANSFER_LAYOUT } from "../PortableWorkTransfer.constants";
import {
  drawTransfer,
  getCopyTextsFromMarkup,
  getCoverTextsFromMarkup,
  getMotionFromThemeName,
  getQuarterFrames,
  getTransferFrameFromMarkup,
  INPUTS,
} from "./transferStage";
import type { DrawnText } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import type { InputName } from "./transferStage";
import { propGt } from "@avandar/utils";

type Scene = { name: InputName; themeName: string };

/** Every input under Classic, and one of them in other fonts and tempos. */
const SCENES: ReadonlyArray<Readonly<Scene>> = [
  ...(Object.keys(INPUTS) as InputName[]).map((name) => {
    return { name, themeName: "classic" };
  }),
  ...[
    "inter-studio",
    "figtree-studio",
    "swinging-travel-0.8",
    "swinging-travel-2.5",
    "slowest-everything",
  ].map((themeName) => {
    return { name: "default" as const, themeName };
  }),
  { name: "dense", themeName: "inter-studio" },
];

/** Whole and quarter frames from just before a move to just after it. */
function _getCoverFrames(themeName: string): number[] {
  const { close, open } = getTransferScheduleFromMotion(
    getMotionFromThemeName(themeName),
  );
  return [close, open].flatMap(({ from, to }) => {
    return getQuarterFrames({ from: Math.floor(from), to: Math.ceil(to) });
  });
}

/**
 * A text with the number of its work. Works may share a name, but each has a
 * row of its own, which its card and its cover entry both stand in.
 */
function _getNumberedLabel({
  top,
  bottom,
  label,
}: Readonly<DrawnText>): string {
  const { row } = TRANSFER_LAYOUT;
  const middle = (top + bottom) / 2;
  return `${Math.floor((middle - row.top) / row.pitch)} ${label}`;
}

/**
 * The texts a viewer sees any part of on the folio: on the cards through the
 * opening, as far as the opaque cover leaves them, and on the cover itself.
 */
function _getTextsOnFolio(markup: string): string[] {
  const coverEdge = getTransferFrameFromMarkup(markup).cover?.right ?? 0;
  const layers = [
    { texts: getCopyTextsFromMarkup(markup), from: coverEdge },
    { texts: getCoverTextsFromMarkup(markup), from: 0 },
  ];
  return layers.flatMap(({ texts, from }) => {
    return texts
      .filter(({ text, clip = text }) => {
        const left = Math.max(text.left, clip.left, from);
        return left < Math.min(text.right, clip.right);
      })
      .map(({ text }) => {
        return _getNumberedLabel(text);
      });
  });
}

/** The cover's texts that reach past the edge it has slid to. */
function _getTextsCutByCoverEdge(markup: string): string[] {
  const coverEdge = getTransferFrameFromMarkup(markup).cover?.right ?? 0;
  return getCoverTextsFromMarkup(markup)
    .filter(propGt("text.right", coverEdge))
    .map(({ text }) => {
      return _getNumberedLabel(text);
    });
}

SCENES.forEach(({ name, themeName }) => {
  const input = INPUTS[name];

  test(`${name} under ${themeName}: no name is on the folio twice or cut by its cover`, () => {
    const faults = _getCoverFrames(themeName).flatMap((frame) => {
      const markup = drawTransfer({ frame, input, themeName });
      const texts = _getTextsOnFolio(markup);
      const twice = texts.filter((text, index) => {
        return texts.indexOf(text) !== index;
      });
      const cut = _getTextsCutByCoverEdge(markup);
      return [
        ...(twice.length > 0 ? [`f${frame} twice: ${twice.join(", ")}`] : []),
        ...(cut.length > 0 ? [`f${frame} cut: ${cut.join(", ")}`] : []),
      ];
    });
    assert.deepEqual(faults, []);
  });

  test(`${name} under ${themeName}: every name is there before and after the cover closes`, () => {
    const { close } = getTransferScheduleFromMotion(
      getMotionFromThemeName(themeName),
    );
    const authored = input.artifacts.flatMap(({ id, label }, index) => {
      return (input.showIdentityTabs ? [label, id] : [label]).map((text) => {
        return `${index} ${text}`;
      });
    });
    [close.from, close.to].forEach((frame) => {
      const markup = drawTransfer({ frame, input, themeName });
      assert.deepEqual(_getTextsOnFolio(markup), authored, `f${frame}`);
    });
  });
});
