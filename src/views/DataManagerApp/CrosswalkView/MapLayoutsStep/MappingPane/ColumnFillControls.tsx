import { ColumnTreatment } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/ColumnTreatment";
import { SourceColumnSelect } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/SourceColumnSelect";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { MappingPaneFillProps } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/MappingPane.types";
import type { ReactNode } from "react";

type Props = MappingPaneFillProps & {
  fill: Extract<CrosswalkMapping.Fill, { kind: "column" }>;
};

/** Source column picker paired with code translation or conversion controls. */
export function ColumnFillControls(props: Readonly<Props>): ReactNode {
  const { fill, setFill } = props;
  return (
    <>
      <SourceColumnSelect
        sourceColumn={fill.sourceColumn}
        sourceColumns={props.sourceColumns}
        profilesBySourceColumn={props.profilesBySourceColumn}
        onChange={(sourceColumn) => {
          setFill({ ...fill, sourceColumn });
        }}
      />
      <ColumnTreatment {...props} />
    </>
  );
}
