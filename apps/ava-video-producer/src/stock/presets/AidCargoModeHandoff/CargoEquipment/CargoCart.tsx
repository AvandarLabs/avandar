import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CargoShape } from "../cargoLook/CargoShape";
import { useCargoFaces } from "../cargoLook/useCargoFaces";
import { DECK_DROP, GROUND_Y, PARCEL } from "../cargoStage.constants";
import type { ReactNode } from "react";

const WHEEL_RADIUS = 5;
/** The frame that the wheels and the legs of the deck are fixed to. */
const FRAME = { top: GROUND_Y - 15, bottom: GROUND_Y - 9 };
/** How far the deck reaches past the first and the last parcel. */
const DECK_MARGIN = 8;

/** The outlines of a cart as long as its load, around its middle. */
function _getCartPaths({
  loadY,
  numParcels,
}: Readonly<{ loadY: number; numParcels: number }>): {
  legs: string;
  frame: string;
  deck: string;
  axles: number[];
} {
  const loadWidth = (numParcels - 1) * PARCEL.pitch + PARCEL.size;
  const half = loadWidth / 2 + DECK_MARGIN;
  const deckY = loadY + DECK_DROP;
  const axle = half - 2 * WHEEL_RADIUS;
  const { top, bottom } = FRAME;
  const cross = `M${-axle} ${deckY} L${axle} ${top} M${axle} ${deckY} L${-axle} ${top}`;
  const handle = `M${-half} ${top} L${-half - 8} 322 H${-half - 16}`;
  return {
    legs: `${cross} ${handle}`,
    frame: `M${-half} ${top} H${half} V${bottom} H${-half} Z`,
    deck: `M${-half} ${deckY} H${half}`,
    axles: [-axle, axle],
  };
}

type Props = {
  /** The middle of the cart. */
  x: number;
  /** The middle of the parcels its deck is level with. */
  loadY: number;
  numParcels: number;
};

/**
 * One cart for the whole load. Its deck rises on crossed legs to the deck of
 * a carrier and sinks to the road, and its wheels never leave the road.
 */
export function CargoCart({
  x,
  loadY,
  numParcels,
}: Readonly<Props>): ReactNode {
  const { inactive } = GraphicThemeHooks.useGraphicTokens().color;
  const { surface, ground } = useCargoFaces();
  const { legs, frame, deck, axles } = _getCartPaths({ loadY, numParcels });
  return (
    <g transform={`translate(${x} 0)`}>
      <CargoShape
        part="equipment"
        shape={{ kind: "path", d: legs }}
        color={inactive}
      />
      <CargoShape
        part="equipment"
        shape={{ kind: "path", d: frame }}
        fill={surface}
        color={inactive}
      />
      <g data-cart-deck="">
        <CargoShape
          part="equipment"
          shape={{ kind: "path", d: deck }}
          color={inactive}
        />
      </g>
      {axles.map((cx) => {
        const cy = GROUND_Y - WHEEL_RADIUS;
        return (
          <g key={cx} data-cart-wheel="">
            <CargoShape
              part="wheel"
              shape={{ kind: "circle", cx, cy, r: WHEEL_RADIUS }}
              fill={ground}
              color={inactive}
            />
          </g>
        );
      })}
    </g>
  );
}
