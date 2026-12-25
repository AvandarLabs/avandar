import { FRACTION_PLACES } from "./fractionPlaces.constants";
import { getCounterPlace } from "./getCounterPlace";
import { getFoldDepth } from "./getFoldDepth";
import { getPartPlaces } from "./getPartPlaces";
import type { Input } from "./FractionMaterialTranslation.schema";

type Material = Input["representations"][number]["material"];

/**
 * Where a hand holds the first part of a material, from its middle. It stays
 * on the upper edge of that part while the material is divided.
 */
export function getContactPoint({
  denominator,
  divided,
  material,
}: Readonly<{ denominator: number; divided: number; material: Material }>): {
  x: number;
  y: number;
} {
  const [part] = getPartPlaces(denominator);
  const top = -FRACTION_PLACES.material.height / 2;
  if (material === "counters") {
    const { x, y, radius } = getCounterPlace({ denominator, divided, part });
    return { x, y: y - radius };
  }
  const bend =
    material === "folded-paper" ? getFoldDepth({ divided, index: 1 }) / 2 : 0;
  return { x: part.center, y: top + bend };
}
