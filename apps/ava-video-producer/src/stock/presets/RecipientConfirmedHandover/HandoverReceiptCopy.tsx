import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HANDOVER_SYMBOLS } from "./handoverSymbols.constants";
import type { Input } from "./RecipientConfirmedHandover.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  x: number;
  received: readonly number[];
  paper: string;
  ink: string;
  strokeWidth: number;
};

type SlipCountProps = {
  x: number;
  y: number;
  ink: string;
  index: number;
  numReceived: number;
  role: ReturnType<
    typeof GraphicThemeHooks.useGraphicTokens
  >["text"]["graphic"]["secondary"];
};

function _renderSlipCount({
  x,
  y,
  ink,
  index,
  numReceived,
  role,
}: Readonly<SlipCountProps>): ReactNode {
  const rowHeight = 17;
  // One line leaves vertical room between the neighboring rows' glyphs.
  const fontSize = Math.min(role.fontSize, rowHeight * 0.75);
  return (
    <MeasuredSvgText
      role="secondary"
      nativePresentation={{
        letterSpacing: (role.letterSpacing ?? 0) * fontSize,
      }}
      fit={{
        slotId: `receipt.copy.${x}.${index}`,
        fieldPath: ["contents", index, "selectedUnits"],
        bounds: { x: x + 48, y: y - 10, width: 54, height: rowHeight },
      }}
    >
      <text
        data-copy-count={numReceived}
        {...{ x: x + 91, y: y + 4, textAnchor: "end", fill: ink }}
        {...{
          fontSize,
          fontFamily: role.fontFamily,
          fontWeight: role.fontWeight,
        }}
      >
        {numReceived}
      </text>
    </MeasuredSvgText>
  );
}

function HandoverReceiptCopyRows({
  input,
  x,
  received,
  ink,
  strokeWidth,
}: Readonly<Omit<Props, "paper">>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return input.contents.map((content, index) => {
    const y = 516 + index * 17;
    return (
      <g key={content.id} data-copy-row={content.id}>
        <g transform={`translate(${x + 21} ${y}) scale(0.65)`}>
          <SteadyShape
            shape={{ kind: "path", d: HANDOVER_SYMBOLS[content.symbol] }}
            profile={tokens.sketch.shape}
            fill="none"
            stroke={ink}
            strokeWidth={Math.min(4, strokeWidth)}
          />
        </g>
        {_renderSlipCount({
          x,
          y,
          ink,
          index,
          numReceived: received[index],
          role: tokens.text.graphic.secondary,
        })}
      </g>
    );
  });
}

/** Prints the master receipt's snapshot on one slip, in matching row order. */
export function HandoverReceiptCopy({
  input,
  x,
  received,
  paper,
  ink,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      <SteadyRect
        x={x}
        y={502}
        width={116}
        height={78}
        rx={scales.corner(tokens.corner.cell)}
        fill={paper}
        stroke={tokens.color.line}
        strokeWidth={strokeWidth}
      />
      <HandoverReceiptCopyRows {...{ input, x, received, ink, strokeWidth }} />
    </>
  );
}
