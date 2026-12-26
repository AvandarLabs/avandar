import { getOpaqueColor } from "../../../primitives/getOpaqueColor/getOpaqueColor";
import { getLeastContrast, LEAST_CONTRAST } from "./clearColorHelpers";

/** How many times more contrast the active color has with the stage. */
const LEAD = 1.2;

/** From a color to the stage behind it, in equal steps. */
const SHARES = Array.from({ length: 51 }, (_, index) => {
  return index / 50;
});

/**
 * A color for what waits, which never stands out as much as the active one. A
 * color that does not stays as it is. Any other one fades into the stage, but
 * only as far as it takes. It stays as it is if it could not be seen then.
 */
export function getQuietColor({
  color,
  active,
  stage,
  grounds,
}: Readonly<{
  color: string;
  /** What has to stand out more. */
  active: string;
  /** Every opaque color of the stage. */
  stage: readonly string[];
  /** Everything the color may be painted on, and still has to be seen on. */
  grounds: readonly string[];
}>): string {
  const mixes = SHARES.map((opacity) => {
    return getOpaqueColor({ color: stage[0], behind: color, opacity });
  });
  const quiet = mixes.find((mix) => {
    const isBehind = stage.every((ground) => {
      const [own, most] = [mix, active].map((line) => {
        return getLeastContrast({ color: line, grounds: [ground] });
      });
      return LEAD * own <= most;
    });
    const contrast = getLeastContrast({ color: mix, grounds });
    return isBehind && contrast >= LEAST_CONTRAST.shape;
  });
  return quiet ?? color;
}
