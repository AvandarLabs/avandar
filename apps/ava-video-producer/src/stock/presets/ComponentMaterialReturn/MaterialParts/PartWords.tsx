import { getMassText } from "../materialTextHelpers";
import { PART_WORDS } from "../materialWords.constants";
import { SceneLabel } from "../SceneLabel";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { MaterialType } from "../useMaterialType";
import type { ReactNode } from "react";

type Props = {
  index: number;
  massKg: number;
  unit: string;
  fieldPath: ReadonlyArray<string | number>;
  /** The part that the words stay inside. */
  container: TextFitContainer;
  type: MaterialType;
};

/** The number of a part, and its mass if every mass has room on its part. */
export function PartWords({
  index,
  massKg,
  unit,
  fieldPath,
  container,
  type,
}: Readonly<Props>): ReactNode {
  const { left, top, width } = container;
  const slotId = fieldPath.join(".");
  const massPath = [...fieldPath, "massKg"];
  const room = {
    x: left + width / 2,
    width: width - PART_WORDS.margin,
    maxLines: 1,
    anchor: "middle",
  } as const;
  return (
    <>
      <g data-part-number={index}>
        <SceneLabel
          {...room}
          text={String(index + 1)}
          fit={{ container, fieldPath, slotId: `${slotId}.ordinal` }}
          y={top + PART_WORDS.number.y}
          bottom={top + PART_WORDS.number.bottom}
          type={type.number}
        />
      </g>
      {type.partMass ? (
        <SceneLabel
          {...room}
          text={getMassText({ massKg, unit })}
          fit={{ container, fieldPath: massPath, slotId: `${slotId}.mass` }}
          y={top + PART_WORDS.mass.y}
          bottom={top + PART_WORDS.mass.bottom}
          type={type.partMass}
        />
      ) : undefined}
    </>
  );
}
