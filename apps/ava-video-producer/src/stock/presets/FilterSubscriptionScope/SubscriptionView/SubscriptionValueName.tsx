import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/roomyLabelHelpers";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SubscriptionLabel } from "../SubscriptionLabel";
import { SUBSCRIPTION_PANEL } from "../subscriptionLayoutHelpers";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = { text: string; viewIndex: number; panel: TextFitContainer };

const SIZE = { step: "xs", usual: 12 } as const;
const MOST_LINES = 3;

/** What the values in the rows are. A short name stands right over them. */
export function SubscriptionValueName({
  text,
  viewIndex,
  panel,
}: Readonly<Props>): ReactNode {
  const { top, inset, words, valueName } = SUBSCRIPTION_PANEL;
  const short = panel.width - words - inset;
  const isShort =
    getRoomyLabelLayout({
      ...{ text, width: short, maxLines: 1, fontSize: SIZE.usual },
      role: GraphicThemeHooks.useGraphicTokens().text.graphic.data,
    }) !== undefined;
  const { y, bottom } = isShort ? valueName.short : valueName.long;
  const left = isShort ? words : inset;
  return (
    <SubscriptionLabel
      {...{ text, size: SIZE }}
      x={panel.left + left}
      width={panel.width - left - inset}
      maxLines={isShort ? 1 : MOST_LINES}
      y={top + y}
      bottom={top + bottom}
      fit={{
        slotId: `views.${viewIndex}.valueLabel`,
        fieldPath: ["metric", "valueLabel"],
        container: panel,
      }}
      isOnView
    />
  );
}
