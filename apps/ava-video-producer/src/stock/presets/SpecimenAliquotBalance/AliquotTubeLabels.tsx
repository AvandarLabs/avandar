import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AliquotVolume } from "./AliquotVolume";
import { TubeId } from "./TubeId";
import type { Input } from "./SpecimenAliquotBalance.schema";
import type { ReactNode } from "react";

type Props = {
  tube: Input["parent"];
  x: number;
  volume: number;
  volumeRange: readonly [number, number];
  fieldPath: ReadonlyArray<string | number>;
  showIdentity: boolean;
};
/** Fixed tube-specific label bands preserve all authored labels and IDs. */
export function AliquotTubeLabels({
  tube,
  x,
  volume,
  volumeRange,
  fieldPath,
  showIdentity,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slotPrefix = fieldPath.join(".");
  return (
    <g>
      <AliquotVolume
        value={volume}
        range={volumeRange}
        {...{ x, y: 310, width: 110, fittedSize: 20, anchor: "middle" }}
        fit={{
          slotId: `volume.${slotPrefix}`,
          fieldPath: [...fieldPath, "volume"],
        }}
      />
      <FitText
        text={tube.label}
        fit={{
          slotId: `${slotPrefix}.label`,
          fieldPath: [...fieldPath, "label"],
        }}
        x={x - 55}
        y={345}
        width={110}
        fontSize={14}
        maxLines={5}
        breakLongWords
        normalizeWhitespace
      />
      {showIdentity ? (
        <TubeId
          {...{ tube, x, fieldPath, slotPrefix, color: tokens.color.accentAlt }}
        />
      ) : undefined}
    </g>
  );
}
