import { LayoutStubListRow } from "../LayoutStubListRow";
import css from "./LayoutStubRows.module.css";
import type { LayoutStubRowOptions } from "../LayoutStubListRow";
import type { Virtualizer } from "@tanstack/react-virtual";
import type { ReactNode } from "react";

type Props = LayoutStubRowOptions & {
  virtualizer: Virtualizer<HTMLDivElement, Element> | undefined;
};

/** Renders LayoutStubList's options directly or inside its virtualized window. */
export function LayoutStubRows({
  virtualizer,
  ...rowOptions
}: Readonly<Props>): ReactNode {
  const { props } = rowOptions;
  if (!virtualizer) {
    return props.layouts.map((layout) => {
      return (
        <LayoutStubListRow
          key={layout.id}
          {...rowOptions}
          layout={layout}
        />
      );
    });
  }
  return (
    <div
      role="presentation"
      className={css.layoutStubListSizer}
      style={{ height: virtualizer.getTotalSize() }}
    >
      {virtualizer.getVirtualItems().map((item) => {
        const layout = props.layouts[item.index];
        return layout ? (
          <div
            key={layout.id}
            ref={virtualizer.measureElement}
            role="presentation"
            data-index={item.index}
            className={css.layoutStubVirtualRow}
            // Computed: each rendered row sits at its own measured offset.
            style={{ transform: `translateY(${item.start}px)` }}
          >
            <LayoutStubListRow
              {...rowOptions}
              layout={layout}
              positionInList={{
                position: item.index + 1,
                count: props.layouts.length,
              }}
            />
          </div>
        ) : undefined;
      })}
    </div>
  );
}
