import { MappingRow } from "./MappingRow/MappingRow";
import type { SchemaMappingInput } from "../../presets/SchemaMapping/SchemaMapping.schema";
import type { ReactNode } from "react";

type Props = {
  input: SchemaMappingInput;
  frame: number;
  accent: string;
  left: number;
  right: number;
};

/** Renders the authored source and target rows for SchemaMapping. */
export function SchemaMappings({
  input,
  frame,
  accent,
  left,
  right,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {input.mappings.map((mapping, mappingIndex) => {
        return (
          <MappingRow
            key={mapping.source}
            label={mapping.source}
            target={mapping.target}
            type={mapping.type}
            numMappings={input.mappings.length}
            index={mappingIndex}
            frame={frame}
            accent={accent}
            left={left}
            right={right}
            showChecks={input.showChecks}
          />
        );
      })}
    </>
  );
}
