import { LayoutStubRow } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/LayoutStub/LayoutStubRow";
import type { CrosswalkLayout } from "$/models/crosswalks/CrosswalkLayout/CrosswalkLayout";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type { LayoutStubListProps } from "./LayoutStubList";
import type { LayoutListKeyboard } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/LayoutStub/useLayoutListKeyboard";
import type { ReactNode } from "react";

/** Shared inputs for rows in LayoutStubList and LayoutStubRows. */
export type LayoutStubRowOptions = {
  props: Readonly<LayoutStubListProps>;
  keyboard: LayoutListKeyboard;
  getOptionId: (layoutId: CrosswalkLayout.Id) => string;
};

type Props = LayoutStubRowOptions & {
  layout: CrosswalkDraft.Layout;
  positionInList?: { position: number; count: number };
};

/** Renders a layout option for the short or virtualized LayoutStubList. */
export function LayoutStubListRow(options: Readonly<Props>): ReactNode {
  const { props, keyboard, layout } = options;
  return (
    <LayoutStubRow
      key={layout.id}
      layout={layout}
      datasetsById={props.datasetsById}
      optionId={options.getOptionId(layout.id)}
      isSelected={layout.id === props.selectedLayoutId}
      isActive={layout.id === keyboard.activeLayoutId}
      positionInList={options.positionInList}
      onSelect={() => {
        keyboard.setActiveLayoutId(layout.id);
        props.onSelectLayout(layout.id);
      }}
    />
  );
}
