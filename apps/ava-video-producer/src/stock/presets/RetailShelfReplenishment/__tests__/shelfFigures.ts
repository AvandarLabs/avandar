import { readShelfFrame, type ShelfFrame } from "./readShelfFrame";
import {
  getBoxAround,
  getLinesFromMarkup,
  getPersonBoxes,
  getUnitBox,
  type Box,
} from "./shelfInk";

/** The painted box of the carrier with its load, from its own markup. */
export function getCarrierBox({
  markup,
  units,
  carrierX,
}: Readonly<ShelfFrame & { markup: string }>): Box {
  const [deck] = getLinesFromMarkup({ markup, marker: "data-deck" });
  const load = units
    .filter(({ owner }) => {
      return owner === "trolley";
    })
    .map(getUnitBox);
  const top = Math.min(
    ...load.map((box) => {
      return box.top;
    }),
    deck[0].y,
  );
  return {
    left: deck[0].x + carrierX - 2,
    right: deck[1].x + carrierX + 2,
    top: top - 2,
    bottom: deck[0].y + 30,
  };
}

/** Everything next to which words are printed, by name. */
export function getFiguresFromMarkup(markup: string): Array<[string, Box]> {
  const drawn = readShelfFrame(markup);
  const lines = ["data-shelf-boards", "data-counter", "data-basket"].flatMap(
    (marker) => {
      return getLinesFromMarkup({ markup, marker }).map(
        (line): [string, Box] => {
          return [marker, getBoxAround(line)];
        },
      );
    },
  );
  const people = (["retailer", "shopper"] as const).flatMap((role) => {
    return getPersonBoxes({
      person: drawn[role],
      hasBadge: role === "retailer",
      stroke: 2.5,
    }).map((box): [string, Box] => {
      return [role, box];
    });
  });
  return [
    ...lines,
    ...people,
    ...drawn.units.map((unit): [string, Box] => {
      return [unit.id, getUnitBox(unit)];
    }),
    ...drawn.slots.map((slot): [string, Box] => {
      return [
        "place",
        {
          left: slot.x,
          right: slot.x + slot.width,
          top: slot.y,
          bottom: slot.y + slot.height,
        },
      ];
    }),
    ["carrier", getCarrierBox({ ...drawn, markup })],
  ];
}
