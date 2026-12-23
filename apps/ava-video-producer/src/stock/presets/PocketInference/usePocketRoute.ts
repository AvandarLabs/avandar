import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARTRIDGE, INSTRUCTION_CARD, RESPONSE_CARD } from "./pocketCards";
import {
  usePocketDeviceContainer,
  usePocketSocketContainer,
} from "./usePocketEnclosures";
import type { Input } from "./PocketInference.schema";

type Point = { x: number; y: number };

/** The route from the instruction through the model to the response. */
export type PocketRoute = {
  /** From the instruction's port up the left gutter to the model. */
  toModel: readonly Point[];
  /** Along the lower margin of the cartridge, under its words. */
  scan: readonly Point[];
  /** From the model down the right gutter to the response's port. */
  toResponse: readonly Point[];
  strokeWidth: number;
  /** How far the pulse's halo reaches from its middle. */
  reach: number;
};

/** The scan's distance from the cartridge's lower edge. */
const SCAN_INSET = 9;
/** The largest halo that stays under the words of the cartridge. */
const MAX_REACH = 7;
/** The smallest one that can still be seen, where a casing leaves no room. */
const MIN_REACH = 3;
/** The widest route line that still reads as a line with an arrowhead. */
const MAX_LINE_WIDTH = 3;

/**
 * Lays the route through the gutters between the casing's inner edge and the
 * socket, and sizes the pulse to them.
 */
export function usePocketRoute(input: Readonly<Input>): PocketRoute {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const device = usePocketDeviceContainer(input.deviceShape);
  const socket = usePocketSocketContainer(input.showCutaway);
  const inner = device.left + device.stroke;
  const gutter = socket.left - socket.stroke - inner;
  const left = inner + gutter / 2;
  // The device is symmetrical, so its right gutter mirrors the left one.
  const right = 2 * device.left + device.width - left;
  const cardLeft = CARTRIDGE.x;
  const cardRight = CARTRIDGE.x + CARTRIDGE.width;
  const scanY = CARTRIDGE.y + CARTRIDGE.height - SCAN_INSET;
  const askY = INSTRUCTION_CARD.y + INSTRUCTION_CARD.height / 2;
  const answerY = RESPONSE_CARD.y + RESPONSE_CARD.height / 2;
  return {
    toModel: [
      { x: cardLeft, y: askY },
      { x: left, y: askY },
      { x: left, y: scanY },
      { x: cardLeft, y: scanY },
    ],
    scan: [
      { x: cardLeft, y: scanY },
      { x: cardRight, y: scanY },
    ],
    toResponse: [
      { x: cardRight, y: scanY },
      { x: right, y: scanY },
      { x: right, y: answerY },
      { x: cardRight, y: answerY },
    ],
    strokeWidth: Math.min(scales.stroke(tokens.stroke.outline), MAX_LINE_WIDTH),
    reach: Math.min(MAX_REACH, Math.max(MIN_REACH, gutter / 2 - 1)),
  };
}
