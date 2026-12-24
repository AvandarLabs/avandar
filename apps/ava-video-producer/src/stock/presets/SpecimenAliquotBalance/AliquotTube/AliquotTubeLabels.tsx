import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AliquotVolume } from "../AliquotVolume";
import {
  ALIQUOT_COLUMNS,
  LABEL_Y,
  type AliquotLayout,
} from "../useAliquotLayout";
import type { AnimatedVolume } from "../getAliquotAnimation";
import type { Input } from "../SpecimenAliquotBalance.schema";
import type { ReactNode } from "react";

type Props = {
  tube: Input["parent"];
  x: number;
  volume: AnimatedVolume;
  layout: AliquotLayout;
  fieldPath: ReadonlyArray<string | number>;
  showIdentity: boolean;
};

/** The name of a tube, and under it the identifier if it shows. */
function _getLabels({
  layout,
  showIdentity,
  idColor,
}: Readonly<{
  layout: AliquotLayout;
  showIdentity: boolean;
  idColor: string;
}>) {
  const name = {
    ...ALIQUOT_COLUMNS.label,
    field: "label",
    y: LABEL_Y,
    bottom: layout.labelBottom,
    color: undefined,
  } as const;
  const identifier = {
    ...ALIQUOT_COLUMNS.id,
    field: "id",
    y: layout.idY,
    bottom: layout.idBottom,
    color: idColor,
  } as const;
  return showIdentity ? [name, identifier] : [name];
}

/** The figure, the name and the identifier under one tube. */
export function AliquotTubeLabels({
  tube,
  x,
  volume,
  layout,
  fieldPath,
  showIdentity,
}: Readonly<Props>): ReactNode {
  const { accentAlt: idColor } = GraphicThemeHooks.useGraphicTokens().color;
  const getFit = (field: "volume" | "label" | "id") => {
    return { fieldPath: [...fieldPath, field] };
  };
  const slotPrefix = fieldPath.join(".");
  return (
    <g>
      <g data-tube-volume={tube.id}>
        <AliquotVolume
          value={volume}
          {...{ x, y: 310, width: 110, fittedSize: 20, anchor: "middle" }}
          fit={{ slotId: `volume.${slotPrefix}`, ...getFit("volume") }}
        />
      </g>
      {_getLabels({ layout, showIdentity, idColor }).map(
        ({ field, ...label }) => {
          return (
            <LabelInRoom
              {...label}
              key={field}
              text={tube[field]}
              x={x}
              anchor="middle"
              fit={{ slotId: `${slotPrefix}.${field}`, ...getFit(field) }}
            />
          );
        },
      )}
    </g>
  );
}
