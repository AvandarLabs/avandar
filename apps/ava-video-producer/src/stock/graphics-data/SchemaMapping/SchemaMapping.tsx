import { Eyebrow } from "../../graphics-common/Eyebrow";
import { Text } from "../../graphics-common/Text";
import { getSchemaMappingPanelPosition } from "../../presets/SchemaMapping/getSchemaMappingPanelLayout";
import { getSchemaMappingStaticTextSlots } from "../../presets/SchemaMapping/getSchemaMappingStaticTextSlots";
import { getFitFromSlot } from "../../textFit/getFitFromSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MappingRow } from "./MappingRow/MappingRow";
import { SchemaPanel } from "./SchemaPanel";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { SchemaMappingInput } from "../../presets/SchemaMapping/SchemaMapping.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: SchemaMappingInput };

function useSchemaMappingLayout() {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const left = getSchemaMappingPanelPosition({ index: 0, theme });
  const right = getSchemaMappingPanelPosition({ index: 1, theme });
  const { heading, caption } = getSchemaMappingStaticTextSlots(theme);
  return { left, right, heading, caption };
}

/** Draws the bounded authored schema-mapping study at an explicit frame. */
export function SchemaMapping({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { left, right, heading, caption } = useSchemaMappingLayout();
  return (
    <g>
      <Eyebrow fit={getFitFromSlot(heading)}>{heading.text}</Eyebrow>
      <SchemaPanel x={left} title={input.sourceLabel} frame={frame} index={0} />
      <SchemaPanel
        x={right}
        title={input.targetLabel}
        frame={frame}
        index={1}
      />
      {input.mappings.map((mapping, i) => {
        return (
          <MappingRow
            key={mapping.source}
            label={mapping.source}
            target={mapping.target}
            type={mapping.type}
            index={i}
            frame={frame}
            accent={accent}
            left={left}
            right={right}
            showChecks={input.showChecks}
          />
        );
      })}
      <Text
        role="note"
        x={caption.x}
        y={caption.y}
        anchor="middle"
        fit={getFitFromSlot(caption)}
      >
        {caption.text}
      </Text>
    </g>
  );
}
