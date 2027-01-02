import { DataFrameToolbar } from "./DataFrameToolbar";
import { GadgetTitleLine } from "./GadgetTitleLine";
import type { DataFrameToolbarProps } from "./DataFrameToolbar";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { ReactNode } from "react";

/** Draws the data gadget's visible title and editing toolbar. */
export function DataFrameTitle({
  block,
  mode,
  onChange,
  automatic,
  name,
  ...toolbarProps
}: Readonly<
  DataFrameToolbarProps & {
    automatic: string;
    name: string | undefined;
    mode: GadgetFrameProps["mode"];
  }
>): ReactNode {
  return (
    <GadgetTitleLine
      title={automatic}
      name={name}
      hidden={block.hideName}
      mode={mode}
      isNumber={block.kind === "number"}
      onName={
        onChange &&
        ((nextName) => {
          return onChange({ name: nextName || undefined }, "name");
        })
      }
    >
      <DataFrameToolbar
        block={block}
        mode={mode}
        onChange={onChange}
        {...toolbarProps}
      />
    </GadgetTitleLine>
  );
}
