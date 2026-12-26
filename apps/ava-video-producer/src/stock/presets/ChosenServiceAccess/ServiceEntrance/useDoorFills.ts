import { TextContrast } from "../../../../videoTheme/TextContrast/TextContrast";
import { getColorOver } from "../../../primitives/getColorOver/getColorOver";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The fill of the room behind a door, and of the door itself. */
export type DoorFills = { room: string; leaf: string };

/**
 * The theme's two card colors, on every entrance alike. The one that stands
 * out more from the stage is the room, so that the door that opens never looks
 * dimmer than the ones that stay closed.
 */
export function useDoorFills(): DoorFills {
  const { ground, surface, elevated } =
    GraphicThemeHooks.useGraphicTokens().color;
  const [surfaceContrast, elevatedContrast] = [surface, elevated].map(
    (color) => {
      return TextContrast.getContrastRatioFromColors({
        foreground: getColorOver({ color, behind: ground, opacity: 1 }),
        background: ground,
      });
    },
  );
  return elevatedContrast >= surfaceContrast
    ? { room: elevated, leaf: surface }
    : { room: surface, leaf: elevated };
}
