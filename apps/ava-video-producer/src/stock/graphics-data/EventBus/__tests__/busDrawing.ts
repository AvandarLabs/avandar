import {
  EVENT_BUS_DEFAULT_INPUT,
  eventBusChangedInput,
} from "../../../presets/EventBus/EventBus.fixtures";
import {
  BUILT_IN_THEMES,
  readStock,
  type StockDrawing,
} from "../../DataPipeline/__tests__/stockDrawing";
import type { EventBusInput } from "../../../presets/EventBus/EventBus.schema";

const PRODUCERS = EVENT_BUS_DEFAULT_INPUT.producers;
const SUBSCRIBERS = EVENT_BUS_DEFAULT_INPUT.subscribers;

/** The default with rows of other lengths. */
export function makeBusInput({
  numProducers,
  numSubscribers,
  showPackets = true,
}: Readonly<{
  numProducers: number;
  numSubscribers: number;
  showPackets?: boolean;
}>): EventBusInput {
  return {
    ...EVENT_BUS_DEFAULT_INPUT,
    producers: PRODUCERS.slice(0, numProducers),
    subscribers: SUBSCRIBERS.slice(0, numSubscribers),
    showPackets,
  };
}

/** The inputs every still state is checked with. */
export const BUS_INPUTS: ReadonlyArray<readonly [string, EventBusInput]> = [
  ["default", EVENT_BUS_DEFAULT_INPUT],
  ["changed", eventBusChangedInput],
  ["changed with packets", { ...eventBusChangedInput, showPackets: true }],
  ["three to one", makeBusInput({ numProducers: 3, numSubscribers: 1 })],
  ["two to three", makeBusInput({ numProducers: 2, numSubscribers: 3 })],
];

/** Draws and reads one frame of the preset. */
export function readBus({
  frame,
  input = EVENT_BUS_DEFAULT_INPUT,
  extreme = BUILT_IN_THEMES[0],
}: Readonly<{
  frame: number;
  input?: EventBusInput;
  extreme?: (typeof BUILT_IN_THEMES)[number];
}>): StockDrawing {
  return readStock({ request: { preset: "event-bus", input }, frame, extreme });
}
