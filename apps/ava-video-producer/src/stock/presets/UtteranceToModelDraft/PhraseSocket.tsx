import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PositionedDraftLabels } from "./PositionedDraftLabels";
import type {
  TextFitContainer,
  TextFitHint,
} from "../../textFit/textFit.types";
import type { Input } from "./UtteranceToModelDraft.schema";
import type { ReactNode } from "react";

/** Identifies the authored model item for DraftSlip and PhraseSocket. */
export type DraftItemFieldPath = readonly [
  "draft",
  keyof Input["draft"],
  number,
];

const ROLE_COPY_KEYS = {
  entities: "entity",
  relationships: "relationship",
  attributes: "attribute",
} as const;

type Props = {
  role: string;
  label: string;
  accent: string;
  fieldPath: DraftItemFieldPath;
  origin: { x: number; y: number };
};
function _getSocketFits({
  fieldPath,
  container,
  isRough,
}: Readonly<{
  fieldPath: DraftItemFieldPath;
  container: TextFitContainer;
  isRough: boolean;
}>): readonly TextFitHint[] {
  const slotPrefix = fieldPath.join(".");
  const enclosingFit = {
    container,
    unsupportedGeometry: isRough ? ("rough-box" as const) : undefined,
  };
  return [
    {
      ...enclosingFit,
      slotId: `${slotPrefix}.role`,
      fieldPath: ["copy", ROLE_COPY_KEYS[fieldPath[1]]],
    },
    {
      ...enclosingFit,
      slotId: `${slotPrefix}.label`,
      fieldPath: [...fieldPath, "label"],
    },
  ];
}

/** The settled model has separate role and authored-label bands. */
export function PhraseSocket({
  role,
  label,
  accent,
  fieldPath,
  origin,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const container = {
    left: origin.x,
    top: origin.y,
    width: 254,
    height: 96,
    radius: scales.corner(tokens.corner.cell),
    stroke: 0.5,
  };
  const isRough = Boolean(
    tokens.sketch.box.roughness && accent && accent !== "none",
  );
  return (
    <g>
      <StockRect
        width={container.width}
        height={container.height}
        rx={container.radius}
        fill={tokens.color.surface}
        stroke={accent}
      />
      <PositionedDraftLabels
        labels={[
          [role, 12, 19, 230, 12, 2],
          [label, 12, 53, 230, 14, 3],
        ]}
        fits={_getSocketFits({ fieldPath, container, isRough })}
        origin={origin}
      />
    </g>
  );
}
