import { FRACTION_PLACES } from "../fractionPlaces.constants";
import { getFoldDepth } from "../getFoldDepth";

const { width: whole, height } = FRACTION_PLACES.material;

/** The outline of the strip between two of its folds, or of all of it. */
export function getPaperPath({
  from,
  to,
  denominator,
  divided,
}: Readonly<{
  from: number;
  to: number;
  denominator: number;
  divided: number;
}>): string {
  const folds = Array.from({ length: to - from + 1 }, (_, step) => {
    const index = from + step;
    const x = (index * whole) / denominator - whole / 2;
    return { x, y: getFoldDepth({ divided, index }) };
  });
  const upper = folds.map(({ x, y }) => {
    return `${x} ${y - height / 2}`;
  });
  const lower = folds.map(({ x, y }) => {
    return `${x} ${y + height / 2}`;
  });
  return `M${[...upper, ...lower.reverse()].join(" L")} Z`;
}
