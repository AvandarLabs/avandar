import css from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/LayoutStub/LayoutStub.module.css";
import { LayoutStubListRow } from "./LayoutStubListRow";
import type { LayoutStubRowOptions } from "./LayoutStubListRow";
import type { Virtualizer } from "@tanstack/react-virtual";
import type { ReactNode } from "react";

type Props = LayoutStubRowOptions & {
  virtualizer: Virtualizer<HTMLDivElement, Element> | undefined;
};

/** Renders all layout options or only the rows in the virtualized window. */
export function LayoutStubRows(options: Readonly<Props>): ReactNode {
  const { virtualizer, ...rowOptions } = options;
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
        ) : null;
      })}
    </div>
  );
}
