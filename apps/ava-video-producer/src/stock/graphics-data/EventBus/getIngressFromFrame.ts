/** Frame the bus, its heading and the first card appear on. */
export const TOPOLOGY_CUE = 12;
/** Frames the subscribers follow the producers after. */
export const SUBSCRIBERS_AFTER = 6;
/** Frames a stem follows its own card after. */
export const STEM_AFTER = 9;
/** The most frames one card waits for its neighbor. */
export const LONGEST_STAGGER = 3;
/** The most frames a card takes to arrive, so its stem finds it in place. */
export const LONGEST_CARD_ENTRANCE = 9;
/** The most frames a stem takes, so every one is complete by f39. */
export const LONGEST_STEM_ENTRANCE = 5;
/** The frames the outward marks answer in, well apart from any event. */
export const TAP_EMPHASIS: Readonly<{
  /** First frame of the emphasis. */
  from: number;
  /** Frame the marks are back at rest on. */
  to: number;
}> = { from: 77, to: 96 };

/** One event on its way from a producer to the bus. */
export type BusIngress = {
  producerIndex: number;
  /** Frame it leaves the producer's card. */
  from: number;
  /** Frame it touches the bus, which is the last one it is drawn on. */
  to: number;
};

/** The window of each producer in list order. */
const INGRESS_WINDOWS: ReadonlyArray<Readonly<BusIngress>> = [
  { producerIndex: 0, from: 40, to: 63 },
  { producerIndex: 1, from: 97, to: 116 },
  { producerIndex: 2, from: 117, to: 136 },
];

/**
 * The one event traveling on a frame, if any. Each producer shows a single
 * event, and it ends at the bus. Nothing says which subscriber takes it, as
 * the input names no routes.
 */
export function getIngressFromFrame({
  frame,
  numProducers,
}: Readonly<{ frame: number; numProducers: number }>): BusIngress | undefined {
  return INGRESS_WINDOWS.slice(0, numProducers).find(({ from, to }) => {
    return frame >= from && frame < to + 1;
  });
}
