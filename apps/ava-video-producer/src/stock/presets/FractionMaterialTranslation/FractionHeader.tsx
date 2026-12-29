import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import type { Input } from "./FractionMaterialTranslation.schema";
import type { FractionType } from "./useFractionType";
import type { ReactNode } from "react";

type Props = { input: Input; type: FractionType };

const LINE = { x: 480, width: 850, anchor: "middle" } as const;
const LESSON = { ...LINE, y: 54, bottom: 66, maxLines: 1 };
const FRACTION = { ...LINE, y: 94, bottom: 106, maxLines: 1 };
const CAPTION = { ...LINE, y: 566, bottom: 594, maxLines: 2 };

/** What the lesson asks for, and the note under the picture. */
export function FractionHeader({
  input: { caption, fraction, lessonLabel, showFractionNotation },
  type,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <LabelInRoom
        {...LESSON}
        y={LESSON.y + type.lesson.drop}
        text={lessonLabel}
        fontSize={type.lesson.fontSize}
        fit={{ slotId: "lessonLabel", fieldPath: ["lessonLabel"] }}
      />
      {showFractionNotation ? (
        <LabelInRoom
          {...FRACTION}
          y={FRACTION.y + type.fraction.drop}
          text={`${fraction.numerator} / ${fraction.denominator}`}
          fontSize={type.fraction.fontSize}
          fit={{ slotId: "fraction", fieldPath: ["fraction"] }}
        />
      ) : undefined}
      <LabelInRoom
        {...CAPTION}
        y={CAPTION.y + type.label.drop}
        text={caption}
        fontSize={type.label.fontSize}
        fit={{ slotId: "caption", fieldPath: ["caption"] }}
      />
    </>
  );
}
