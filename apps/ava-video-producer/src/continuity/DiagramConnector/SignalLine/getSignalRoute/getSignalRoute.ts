import { CONTINUITY_STAGE } from "../../../continuityStage";
import type { ContinuityAnchor } from "../../../continuitySchema/continuitySchema";

/** The tightest corner that still reads as a bend and not as a kink. */
const LEAST_BEND = 8;
/** The least room between a line and the edge of the stage. */
const STAGE_MARGIN = 40;
/** Where a cubic's control points stand to draw a quarter of a circle. */
const QUARTER_CIRCLE = 0.5523;

type Point = { x: number; y: number };

function _getMiddle({ y, height }: ContinuityAnchor): number {
  return y + height / 2;
}

/** A corner from one straight piece into the next, rounded. */
function _drawCorner({
  from,
  corner,
  to,
}: Readonly<Record<"from" | "corner" | "to", Point>>): string {
  const [first, second] = [from, to].map((end) => {
    return [
      end.x + (corner.x - end.x) * QUARTER_CIRCLE,
      end.y + (corner.y - end.y) * QUARTER_CIRCLE,
    ].join(" ");
  });
  return `L ${from.x} ${from.y} C ${first} ${second} ${to.x} ${to.y}`;
}

/**
 * The way from a control's edge to a port, as an SVG path of straight pieces
 * and two rounded corners. It leaves sideways, goes up or down beside the
 * control, and turns back to the port. Whatever stands in the control's own
 * column, such as its menu or the next button, is therefore passed on the side.
 * The port's place on its card decides which side that is.
 */
export function getSignalRoute({
  source,
  port,
  card,
  bend,
}: Readonly<{
  /** The control the signal leaves. */
  source: ContinuityAnchor;
  /** The port it arrives at, on the left or right edge of the card. */
  port: ContinuityAnchor;
  card: ContinuityAnchor;
  /** How round the corners are. The line keeps twice as far off the control. */
  bend: number;
}>): string {
  const isLeft = port.x + port.width / 2 < card.x + card.width / 2;
  const side = isLeft ? -1 : 1;
  const [startX, endX] = [source, port].map(({ x, width }) => {
    return isLeft ? x : x + width;
  });
  const [startY, endY] = [_getMiddle(source), _getMiddle(port)];
  const swing = 2 * Math.max(LEAST_BEND, bend);
  const outermost = isLeft ? Math.min(startX, endX) : Math.max(startX, endX);
  // A control or a port inside the margin takes the line there with it, or the
  // line would have to turn back to reach it.
  const farthest = CONTINUITY_STAGE.width - STAGE_MARGIN;
  const laneX = isLeft
    ? Math.max(Math.min(STAGE_MARGIN, outermost), outermost - swing)
    : Math.min(Math.max(farthest, outermost), outermost + swing);
  const radius = Math.min(
    swing / 2,
    Math.abs(endY - startY) / 2,
    Math.abs(laneX - startX) / 2,
    Math.abs(laneX - endX) / 2,
  );
  const turn = Math.sign(endY - startY) * radius;
  return [
    `M ${startX} ${startY}`,
    _drawCorner({
      from: { x: laneX - side * radius, y: startY },
      corner: { x: laneX, y: startY },
      to: { x: laneX, y: startY + turn },
    }),
    _drawCorner({
      from: { x: laneX, y: endY - turn },
      corner: { x: laneX, y: endY },
      to: { x: laneX - side * radius, y: endY },
    }),
    `L ${endX} ${endY}`,
  ].join(" ");
}
