import { Motion } from "../../../src/motion";

/** Characters the reenactment types each second. */
const TYPING_SPEED = 30;

/**
 * The SQL typed by a frame, one character at a time. A `mention` is a run of
 * the text the product inserts in one step, as its `@` autocomplete does with
 * a quoted dataset ID: it is whole from its first character's frame, and the
 * text after it keeps the frames it has without one.
 */
export function getTypedSql({
  frame,
  at,
  text,
  mention = "",
}: Readonly<{
  frame: number;
  /** Frame the typing starts from. */
  at: number;
  text: string;
  mention?: string;
}>): string {
  const typed = Motion.typed({ frame, at, text, cps: TYPING_SPEED });
  const start = text.indexOf(mention);
  const end = start + mention.length;
  return typed.length > start && typed.length < end
    ? text.slice(0, end)
    : typed;
}
