import { z } from "zod";
import { ContinuityThesisShared } from "../../ContinuityThesis/ContinuityThesisShared";
import type { ContinuityBeat } from "../continuitySchema";

const copy = z.string().trim().min(1).max(120);
/** Beat frames a finished line stands before its beat leaves. */
const READING_HOLD = 12;

/**
 * A statement: lines that lead up to one takeaway, which is underlined once it
 * has been read. A storyboard authors it as the content of a beat.
 *
 * Any of the three options breaks the statement into measured rows and draws
 * one line under every row of the takeaway, from left to right. Leave all of
 * them out for lines that enter one after another and a line drawn there and
 * back under a takeaway of one row.
 */
export const thesisSchema = z.strictObject({
  kind: z.literal("thesis"),
  lines: z.array(copy).min(2).max(4),
  emphasis: copy,
  /**
   * The title, the lines and the takeaway are whole from the beat's first
   * frame, or from `ink.inFrom` in an overlap that sets ink. Text too long for
   * its part of the stage is made smaller.
   */
  settled: z.boolean().optional(),
  /**
   * Set it to "emphasis" to give the takeaway the type of the lines, and the
   * lines the smaller type of the takeaway. Leave it out for lines that are
   * larger than what they lead to.
   */
  leads: z.literal("emphasis").optional(),
  /**
   * How the line under the takeaway is drawn. Leave it out for the theme's
   * draw-in length. Text too long for its part of the stage is made smaller.
   */
  underline: z
    .strictObject({
      /**
       * Frames the drawing takes at the theme's normal tempo. The slowest
       * tempo needs a quarter more, and the beat has to leave room for that.
       */
      drawFrames: z.number().int().min(1).max(90),
    })
    .optional(),
});

/** Check that a statement's title and line fit the beat they are drawn in. */
export function validateBeatThesis({
  beat: { content, transition },
  departsAt,
  issue,
}: Readonly<{
  beat: ContinuityBeat;
  /** Beat frame on which its outgoing overlap starts. */
  departsAt: number;
  issue: (message: string) => void;
}>): void {
  if (content.kind !== "thesis") {
    return;
  }
  if (content.settled && transition.titleFrom !== undefined) {
    issue("A settled statement has its title from the first frame");
  }
  if (
    content.underline &&
    ContinuityThesisShared.UNDERLINE_CUE +
      ContinuityThesisShared.getLongestDrawing(content.underline.drawFrames) +
      READING_HOLD >
      departsAt
  ) {
    issue("An underline needs a reading hold before its beat leaves");
  }
}
