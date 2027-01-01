import { useMemo } from "react";
import { ObjectArrayCollapsibleList } from "./ObjectArrayCollapsibleList/ObjectArrayCollapsibleList";
import { ObjectArrayTable } from "./ObjectArrayTable";
import type {
  DescribableObject,
  GenericRootData,
  GetChildObjects,
  ObjectArrayRenderOptions,
} from "../../ObjectDescriptionList.types";

type Props<T extends DescribableObject, RootData extends GenericRootData> = {
  values: readonly T[];
  maxItemsCount?: number;
  rootData: RootData;

  /** Called when a value is edited and the changes are submitted */
  onSubmitChange?: (
    newValue: GetChildObjects<RootData>,
    previousValue: GetChildObjects<RootData>,
  ) => void;
} & ObjectArrayRenderOptions<T, RootData>;

/**
 * Renders an array of entities either as a table or as a list of
 * collapsible entity descriptions.
 */
export function ObjectArrayBlock<
  T extends DescribableObject,
  RootData extends GenericRootData,
>({
  values,
  rootData,
  onSubmitChange,
  itemRenderOptions,
  maxItemsCount,
  ...moreRenderOptions
}: Props<T, RootData>): JSX.Element | null {
  const valuesToRender = useMemo(() => {
    return maxItemsCount === undefined
      ? values
      : values.slice(0, maxItemsCount);
  }, [values, maxItemsCount]);

  if (valuesToRender.length === 0) {
    return null;
  }

  if (moreRenderOptions.renderAsTable) {
    return (
      <ObjectArrayTable
        valuesToRender={valuesToRender}
        rootData={rootData}
        itemRenderOptions={itemRenderOptions}
        onSubmitChange={onSubmitChange}
        tableRenderOptions={moreRenderOptions}
      />
    );
  }

  return (
    <ObjectArrayCollapsibleList
      valuesToRender={valuesToRender}
      totalCount={values.length}
      rootData={rootData}
      itemRenderOptions={itemRenderOptions}
      onSubmitChange={onSubmitChange}
      listRenderOptions={moreRenderOptions}
    />
  );
}
