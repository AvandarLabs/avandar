/** How far the paper bends at a fold while it is creased. */
const DEPTH = 14;

/** How deep the paper hangs at one of its folds. Every second one bends. */
export function getFoldDepth({
  divided,
  index,
}: Readonly<{ divided: number; index: number }>): number {
  return index % 2 === 0 ? 0 : DEPTH * Math.sin(divided * Math.PI);
}
