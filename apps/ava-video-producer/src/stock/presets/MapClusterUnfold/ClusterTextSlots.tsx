import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClusterTextSlotsContext } from "./ClusterTextSlotsContext";
import { getMapClusterUnfoldTextSlots } from "./getMapClusterUnfoldTextSlots";
import type { Input } from "./MapClusterUnfold.schema";
import type { ReactNode } from "react";
/** Supplies intrinsic text slots to the cluster drawing children. */
export function ClusterTextSlots({
  input,
  children,
}: Readonly<{ input: Input; children: ReactNode }>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getMapClusterUnfoldTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <ClusterTextSlotsContext.Provider value={slots}>
      {children}
    </ClusterTextSlotsContext.Provider>
  );
}
