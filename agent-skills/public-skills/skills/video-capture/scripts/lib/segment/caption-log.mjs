import { captionToPlainText } from "../markup.mjs";

/**
 * Creates a segment's log of what each caption said and when it was on
 * screen, by the `now` clock. `createSegment` saves `captions` for the SRT
 * and the review frames.
 */
export function createCaptionLog(now) {
  const captions = [];
  let openCaption = null;
  const close = () => {
    if (openCaption) {
      captions.push({ ...openCaption, end: now() });
    }
    openCaption = null;
  };
  return {
    captions,
    /** Ends the open caption, then starts logging `text` if there is one. */
    open: (text, step) => {
      close();
      openCaption = text
        ? { start: now(), text: captionToPlainText(text, step) }
        : null;
    },
    /** Ends the open caption at the current time. */
    close,
  };
}
