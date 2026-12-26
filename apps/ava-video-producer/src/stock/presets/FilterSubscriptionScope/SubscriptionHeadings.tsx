import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import {
  getRoomyLabelLayout,
  getRoomyTypeFromRooms,
} from "../../primitives/RoomyLabel/roomyLabelHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SubscriptionLabel } from "./SubscriptionLabel";
import { SUBSCRIPTION_STAGE } from "./subscriptionLayoutHelpers";
import type { Input } from "./FilterSubscriptionScope.schema";
import type { ReactNode } from "react";

const { left, width } = SUBSCRIPTION_STAGE;
/** The room between the names of the source and of the result. */
const GAP = 28;
const CONTEXT = { x: left, width, y: 28, bottom: 38, maxLines: 1 };
const NAME = { width: (width - GAP) / 2, y: 52, bottom: 73, maxLines: 3 };
const NAME_SIZE = { step: "xs", usual: 12 } as const;

/**
 * What the example is about, and the names of its source and its result. They
 * follow each other on one line, so that neither is over a view as its title.
 */
export function SubscriptionHeadings({
  copy,
}: Readonly<Pick<Input, "copy">>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const themeSize = GraphicThemeHooks.useGraphicFontSize(NAME_SIZE.step);
  const source = { ...NAME, text: copy.source };
  const rooms = [source, { ...NAME, text: copy.result }];
  const { fontSize } = getRoomyTypeFromRooms({
    role,
    themeSize,
    usualSize: NAME_SIZE.usual,
    rooms,
  });
  const layout = getRoomyLabelLayout({ ...source, role, fontSize });
  const sourceWidth = layout ? getPaintedWidthFromLayout(layout) : NAME.width;
  const shared = { ...NAME, rooms, size: NAME_SIZE };
  return (
    <>
      <SubscriptionLabel
        {...CONTEXT}
        text={copy.context}
        size={{ step: "xl", usual: 14 }}
        fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
      />
      <SubscriptionLabel
        {...shared}
        x={left}
        text={copy.source}
        fit={{ slotId: "copy.source", fieldPath: ["copy", "source"] }}
      />
      <SubscriptionLabel
        {...shared}
        x={left + Math.min(NAME.width, sourceWidth) + GAP}
        text={copy.result}
        fit={{ slotId: "copy.result", fieldPath: ["copy", "result"] }}
      />
    </>
  );
}
