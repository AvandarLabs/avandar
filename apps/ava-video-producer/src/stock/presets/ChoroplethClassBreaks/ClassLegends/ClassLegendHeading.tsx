import { ClassBreakLabel } from "../ClassBreakLabel";
import { SCHEME_CARDS } from "../classBreakPlaces.constants";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../ChoroplethClassBreaks.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: 0 | 1;
  box: TextFitContainer;
  card: "surface" | undefined;
};

const WORDS = { x: SCHEME_CARDS.left + 12, width: SCHEME_CARDS.width - 24 };
const NAME = { y: 21, bottom: 64, maxLines: 3 };
const UNIT = { y: 78, bottom: 98, maxLines: 2 };

/** The name of a scheme and the unit of its border. */
export function ClassLegendHeading({
  input: { schemes, unitLabel },
  index,
  box,
  card,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <ClassBreakLabel
        {...{ ...WORDS, card }}
        text={schemes[index].label}
        y={box.top + NAME.y}
        bottom={box.top + NAME.bottom}
        maxLines={NAME.maxLines}
        kind="heading"
        fit={{
          slotId: `schemes.${index}.label`,
          fieldPath: ["schemes", index, "label"],
          container: box,
        }}
      />
      <ClassBreakLabel
        {...{ ...WORDS, card }}
        text={unitLabel}
        y={box.top + UNIT.y}
        bottom={box.top + UNIT.bottom}
        maxLines={UNIT.maxLines}
        kind="label"
        fit={{
          slotId: `schemes.${index}.unit`,
          fieldPath: ["unitLabel"],
          container: box,
        }}
      />
    </>
  );
}
