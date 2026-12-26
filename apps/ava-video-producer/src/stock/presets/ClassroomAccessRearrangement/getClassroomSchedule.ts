import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./ClassroomAccessRearrangement.schema";

type Kind = Input["adaptations"][number]["kind"];

/** The frames of one change of the room: at rest until `from` and from `to`. */
export type Change = { from: number; to: number };

/** The cues of the scene. */
export type ClassroomSchedule = {
  /** The changes that were chosen. The others never happen. */
  changes: Partial<Record<Kind, Change>>;
  /**
   * The room is as the learners will use it. Its new name, the opening of the
   * floor and everything after them follow this frame.
   */
  settled: number;
  /** The entrance is open and the approach is drawn. */
  opened: number;
  /** The learners set out. */
  departure: number;
  /** The last learner is in their place. */
  arrival: number;
};

const LOOP_FRAMES = 180;
/** The first change starts on this frame under every theme. */
const START = 33;
/** At the usual tempo, in frames after the start. */
const USUAL = { settled: 37, opened: 48, departure: 49, arrival: 86 };
/** Everybody is in place for at least this long before the loop fades. */
const READING_FRAMES = 12;
/** The least time the scene is given, whatever a theme makes of the loop. */
const LEAST_FRAMES = 43;

/** The changes follow each other in this order. */
const KINDS: readonly Kind[] = [
  "clear-approach",
  "shared-table",
  "large-print-board",
];
/**
 * When the changes take place at the usual tempo, by how many were chosen. The
 * next one sets out just before the one ahead of it comes to rest.
 */
const USUAL_CHANGES: Record<number, readonly Change[]> = {
  1: [{ from: 0, to: 29 }],
  2: [
    { from: 0, to: 22 },
    { from: 18, to: 32 },
  ],
  3: [
    { from: 0, to: 20 },
    { from: 16, to: 26 },
    { from: 23, to: 32 },
  ],
};

/** The cues of the scene at the tempo of a theme. */
export function getClassroomSchedule({
  adaptations,
  motion,
}: Readonly<
  Pick<Input, "adaptations"> & { motion: VideoMotion }
>): ClassroomSchedule {
  const mostFrames =
    LOOP_FRAMES - motion.loopFade.graphic - READING_FRAMES - START;
  // A theme without tempo would take forever.
  const frames = Math.min(
    motion.scale(USUAL.arrival),
    Math.max(mostFrames, LEAST_FRAMES),
  );
  const at = (usual: number): number => {
    return START + (usual * frames) / USUAL.arrival;
  };
  const chosen = KINDS.filter((kind) => {
    return adaptations.some((adaptation) => {
      return adaptation.kind === kind;
    });
  });
  const changes = chosen.map((kind, index) => {
    const { from, to } = USUAL_CHANGES[chosen.length][index];
    return [kind, { from: at(from), to: at(to) }];
  });
  return {
    changes: Object.fromEntries(changes),
    settled: at(USUAL.settled),
    opened: at(USUAL.opened),
    departure: at(USUAL.departure),
    arrival: at(USUAL.arrival),
  };
}
