import { SourceSection } from "./SourceSection";
import type { TableLayout } from "../layout/layout.types";
import type { Input } from "../RepeatingBlocksToTable.schema";
import type { ReactNode } from "react";

type Props = { input: Input; layout: TableLayout; accent: string };

/** The sections as they were written. Nothing about them ever changes. */
export function SourceSections(props: Readonly<Props>): ReactNode {
  return (
    <g data-source-sections="">
      {props.input.blocks.map(({ id }, blockIndex) => {
        return <SourceSection key={id} {...{ ...props, blockIndex }} />;
      })}
    </g>
  );
}
