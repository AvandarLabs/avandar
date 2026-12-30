/** A rectangle in the graphic's viewBox units. */
export type TraversalBox = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

type Point = { x: number; y: number };

/** A straight line of paint, for example a trail or an arrowhead's body. */
export type TraversalLine = {
  from: Point;
  to: Point;
  halfWidth: number;
};

/** The part of a line inside a box, as fractions of the line's length. */
export type LineSpan = { start: number; end: number };

/**
 * The part of a line whose paint comes within `clearance` of a box, or
 * undefined when it stays clear. For example, it tells whether an edge
 * strikes a label, and where the edge has to break if it does.
 */
export function getSpanFromLineInBox({
  line,
  box,
  clearance,
}: Readonly<{
  line: TraversalLine;
  box: TraversalBox;
  clearance: number;
}>): LineSpan | undefined {
  const { from, to } = line;
  const margin = line.halfWidth + clearance;
  const step = { x: to.x - from.x, y: to.y - from.y };
  if (step.x === 0 && step.y === 0) {
    return undefined;
  }
  // The line is inside the grown box where it is inside both of its axes.
  const spans = [
    { origin: from.x, step: step.x, low: box.left, high: box.right },
    { origin: from.y, step: step.y, low: box.top, high: box.bottom },
  ].map((axis) => {
    const low = axis.low - margin - axis.origin;
    const high = axis.high + margin - axis.origin;
    if (axis.step === 0) {
      return low < 0 && high > 0 ? { start: 0, end: 1 } : { start: 1, end: 0 };
    }
    const ends = [low / axis.step, high / axis.step];
    return { start: Math.min(...ends), end: Math.max(...ends) };
  });
  const start = Math.max(0, spans[0].start, spans[1].start);
  const end = Math.min(1, spans[0].end, spans[1].end);
  return start < end ? { start, end } : undefined;
}

function _cutSpans({
  spans,
  cut,
}: Readonly<{ spans: readonly LineSpan[]; cut: LineSpan }>): LineSpan[] {
  return spans.flatMap(({ start, end }) => {
    return [
      { start, end: Math.min(end, cut.start) },
      { start: Math.max(start, cut.end), end },
    ].filter((span) => {
      return span.end > span.start;
    });
  });
}

type GetClearSpansFromLineOptions = {
  line: TraversalLine;
  boxes: readonly TraversalBox[];
  clearance: number;
  /** Both are fractions of the line's length. */
  visibleEnd: number;
  minRun: number;
};

/**
 * What is drawn of a line that breaks around the boxes it strikes, in order
 * along the line. For example, an edge breaks around a label it cannot avoid.
 *
 * One run of at least `minRun` always stays before `visibleEnd`, where the
 * line's arrowhead covers it. A box that would leave less than that is not
 * cut out: the line passes under it instead of vanishing.
 */
export function getClearSpansFromLine({
  line,
  boxes,
  clearance,
  visibleEnd,
  minRun,
}: Readonly<GetClearSpansFromLineOptions>): LineSpan[] {
  return boxes.reduce<LineSpan[]>(
    (spans, box) => {
      const cut = getSpanFromLineInBox({ line, box, clearance });
      const broken = cut ? _cutSpans({ spans, cut }) : spans;
      const isVisible = broken.some(({ start, end }) => {
        return Math.min(end, visibleEnd) - start >= minRun;
      });
      return isVisible ? broken : spans;
    },
    [{ start: 0, end: 1 }],
  );
}

/** Whether two boxes come within `clearance` of each other. */
export function areBoxesNear({
  first,
  second,
  clearance,
}: Readonly<{
  first: TraversalBox;
  second: TraversalBox;
  clearance: number;
}>): boolean {
  return (
    first.left < second.right + clearance &&
    second.left < first.right + clearance &&
    first.top < second.bottom + clearance &&
    second.top < first.bottom + clearance
  );
}

/** How far a point is from the nearest part of a box, zero inside it. */
export function getDistanceFromPointToBox({
  point,
  box,
}: Readonly<{ point: Point; box: TraversalBox }>): number {
  return Math.hypot(
    Math.max(box.left - point.x, 0, point.x - box.right),
    Math.max(box.top - point.y, 0, point.y - box.bottom),
  );
}

/**
 * How much of one span shows once `drawn` of its whole line has, both from 0
 * to 1. A line that draws itself in fills its spans in turn with it.
 */
export function getSpanProgress({
  span,
  drawn,
}: Readonly<{ span: LineSpan; drawn: number }>): number {
  if (span.start === span.end) {
    return drawn >= span.end ? 1 : 0;
  }
  const progress = (drawn - span.start) / (span.end - span.start);
  return Math.min(1, Math.max(0, progress));
}
