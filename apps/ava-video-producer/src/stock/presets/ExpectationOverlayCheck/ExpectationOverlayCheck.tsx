import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ExpectationStation } from "./ExpectationStation";
import { getExpectationTextSlots } from "./getExpectationTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ExpectationOverlayCheck.schema";
import type { ReactNode } from "react";
/** Frame-driven expected/observed string comparison. */
export type Props = GraphicProps & { input: Input };
/** Registers exact expectations while missing observations stay unjudged. */
export function ExpectationOverlayCheck(props: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getExpectationTextSlots({
    input: props.input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <ExpectationContent {...props} />
    </StockTextSlotsContext.Provider>
  );
}
function ExpectationContent({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <ExpectationHeading />
      {input.tests.map((item, index) => {
        return (
          <ExpectationStation
            key={item.id}
            item={item}
            index={index}
            frame={frame}
            input={input}
            accent={accent}
          />
        );
      })}
    </g>
  );
}

function ExpectationHeading(): ReactNode {
  const slot = useStockWrappedTextSlot("exampleLabel");
  return (
    <LabelSlots
      slotContexts={[slot]}
      labels={[[slot.text, slot.x, slot.y, slot.width, 16, slot.maxLines]]}
    />
  );
}
