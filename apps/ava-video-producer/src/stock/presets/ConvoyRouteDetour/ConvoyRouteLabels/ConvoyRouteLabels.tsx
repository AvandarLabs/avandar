import { ConvoyLabel } from "../ConvoyLabel";
import { CONVOY_ROOMS } from "../useConvoyTypes";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../ConvoyRouteDetour.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  accent: string;
  /** The size of all labels under the map. */
  type: RoomyType;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

/** Paints optional route captions along the bottom rail for ConvoyCopy. */
export function ConvoyRouteLabels({
  input,
  accent,
  tokens,
  type,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {input.showRouteLabels
        ? input.routes.map((route, index) => {
            return (
              <ConvoyLabel
                key={route.role}
                text={route.label}
                fieldPath={["routes", index, "label"]}
                x={350 + index * 300}
                y={CONVOY_ROOMS.key.y}
                width={CONVOY_ROOMS.key.width}
                maxLines={CONVOY_ROOMS.key.maxLines}
                type={type}
                color={
                  route.role === "detour" ? accent : tokens.color.textMuted
                }
              />
            );
          })
        : undefined}
    </>
  );
}
