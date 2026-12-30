import {
  getPaintedInkFromMarkup,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { AREA_INPUTS, areaStage } from "./areaStage";
import type { Input } from "../ProportionalSymbolArea.schema";

/** One frame, of the default input under Classic unless named. */
export type AreaShot = {
  input?: Input;
  frame: number;
  themeName?: string;
};

/** The ink of frames that were read before, as several marks share a frame. */
const FRAMES = new Map<string, Ink[]>();

function _getFrameInk({
  input = AREA_INPUTS.default,
  ...shot
}: Readonly<AreaShot>): Ink[] {
  const key = JSON.stringify({ input, ...shot });
  const ink =
    FRAMES.get(key) ??
    getPaintedInkFromMarkup(areaStage.draw({ input, ...shot }));
  FRAMES.set(key, ink);
  return ink;
}

/** What is painted under one mark, with its strength. */
export function getAreaInk({
  name,
  ...shot
}: Readonly<AreaShot & Readonly<{ name: string }>>): Ink[] {
  return _getFrameInk(shot).filter(({ data }) => {
    return data[`data-${name}`] !== undefined;
  });
}

/** The marks of a kind on the map that are at least this strong. */
export function getAreaMarks({
  name,
  atLeast = 0,
  ...shot
}: Readonly<
  AreaShot & Readonly<{ name: string; atLeast?: number }>
>): string[] {
  const marks = getAreaInk({ name, ...shot }).filter(({ opacity, data }) => {
    return opacity >= atLeast && !data[`data-${name}`].startsWith("key");
  });
  return [
    ...new Set(
      marks.map(({ data }) => {
        return data[`data-${name}`];
      }),
    ),
  ];
}
