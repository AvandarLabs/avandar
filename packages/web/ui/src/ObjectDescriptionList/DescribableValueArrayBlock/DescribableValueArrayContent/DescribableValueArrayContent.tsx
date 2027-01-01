import { ScrollArea } from "@mantine/core";
import { DescribableValueArraySections } from "./DescribableValueArraySections";
import type {
  GenericRootData,
  GetChildObjects,
} from "../../ObjectDescriptionList.types";
import type {
  ArrayContentRenderOptions,
  PartitionedDescribableValues,
} from "./DescribableValueArraySections";
import type { ReactNode } from "react";

type Props<T, RootData extends GenericRootData> = {
  partitioned: PartitionedDescribableValues<T>;
  renderOptions: ArrayContentRenderOptions<T, RootData>;
  maxItemsCount?: number;
  maxHeight?: string | number;
  customRenderedArray?: ReactNode;
  rootData: RootData;
  onSubmitChange?: (
    newValue: GetChildObjects<RootData>,
    previousValue: GetChildObjects<RootData>,
  ) => void;
};

/** Renders partitioned primitive, object, and nested array blocks. */
export function DescribableValueArrayContent<
  T,
  RootData extends GenericRootData,
>({
  partitioned,
  renderOptions,
  maxItemsCount,
  maxHeight,
  customRenderedArray,
  rootData,
  onSubmitChange,
}: Readonly<Props<T, RootData>>): JSX.Element {
  const contentBlock =
    customRenderedArray !== undefined ? (
      customRenderedArray
    ) : (
      <DescribableValueArraySections
        partitioned={partitioned}
        renderOptions={renderOptions}
        maxItemsCount={maxItemsCount}
        rootData={rootData}
        onSubmitChange={onSubmitChange}
      />
    );

  return maxHeight === undefined ? (
    <>{contentBlock}</>
  ) : (
    <ScrollArea.Autosize mah={maxHeight} type="auto">
      {contentBlock}
    </ScrollArea.Autosize>
  );
}
