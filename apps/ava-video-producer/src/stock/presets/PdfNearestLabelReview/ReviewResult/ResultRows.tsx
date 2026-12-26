import { getCenteredBaseline, PANEL } from "../reviewLayout.constants";
import { ReviewLiteral } from "../ReviewLiteral";
import { ReviewNumber } from "../ReviewNumber";
import { useLiteralWidth } from "../useLiteralWidth";
import { useNumberSize } from "../useNumberSize";
import { useNumberSizes } from "../useNumberSizes";
import { getRowCenter, VALUES } from "./panelRows.constants";
import { ReviewedName } from "./ReviewedName";
import { RowNames } from "./RowNames";
import type { Input } from "../PdfNearestLabelReview.schema";
import type { ReactNode } from "react";

/** The largest size at which the exact figure fits its column. */
function useFigureSize(text: string) {
  const share = useLiteralWidth(text);
  const sizes = useNumberSizes();
  return (
    sizes.find((size) => {
      return share * size <= VALUES.width;
    }) ?? sizes[sizes.length - 1]
  );
}

/** Who the figure belongs to, the figure itself and where it stands. */
export function ResultRows({ input }: Readonly<{ input: Input }>): ReactNode {
  const { text, x, y } = input.figure;
  const coordinates = `≈ ${x.toPrecision(4)}, ${y.toPrecision(4)}`;
  const { width } = VALUES;
  const figureSize = useFigureSize(text);
  const placeSize = useNumberSize({ texts: [coordinates], width });
  return (
    <>
      <RowNames />
      <ReviewedName input={input} />
      <ReviewLiteral
        value={text}
        x={VALUES.x}
        y={getCenteredBaseline({
          center: getRowCenter(1),
          fontSize: figureSize,
        })}
        fontSize={figureSize}
        slotId="extraction.figure"
        bounds={PANEL}
      />
      <ReviewNumber
        {...VALUES}
        text={coordinates}
        y={getCenteredBaseline({
          center: getRowCenter(2),
          fontSize: placeSize,
        })}
        fontSize={placeSize}
        card="surface"
        fit={{ slotId: "extraction.coordinates", fieldPath: ["figure"] }}
      />
    </>
  );
}
