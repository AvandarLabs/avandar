import { LayoutStubListRow } from "../LayoutStubListRow";
import { LayoutStubVirtualRows } from "./LayoutStubVirtualRows";
import type { LayoutStubRowOptions } from "../LayoutStubListRow";
import type { Virtualizer } from "@tanstack/react-virtual";
import type { ReactNode } from "react";

type Props = LayoutStubRowOptions & {
  virtualizer: Virtualizer<HTMLDivElement, Element> | undefined;
};

/** Renders LayoutStubList options directly or inside its virtualized window. */
export function LayoutStubRows({
  virtualizer,
  ...rowOptions
}: Readonly<Props>): ReactNode {
  if (!virtualizer) {
    return rowOptions.props.layouts.map((layout) => {
      return (
        <LayoutStubListRow key={layout.id} {...rowOptions} layout={layout} />
      );
    });
  }
  return <LayoutStubVirtualRows {...rowOptions} virtualizer={virtualizer} />;
}
