import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClassTextSlotsContext } from "./ClassTextSlotsContext";
import { getChoroplethClassBreaksTextSlots } from "./getChoroplethClassBreaksTextSlots";
import type { Input } from "./ChoroplethClassBreaks.schema";
import type { ReactNode } from "react";

type Props = { input: Input; children: ReactNode };

/** Supplies the pure full-reveal slots to choropleth drawing consumers. */
export function ClassTextSlots({
  input,
  children,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getChoroplethClassBreaksTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <ClassTextSlotsContext.Provider value={slots}>
      {children}
    </ClassTextSlotsContext.Provider>
  );
}
