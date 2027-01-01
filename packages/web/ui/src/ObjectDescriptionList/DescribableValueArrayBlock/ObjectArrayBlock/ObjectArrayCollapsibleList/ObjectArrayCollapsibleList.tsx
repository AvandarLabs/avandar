import { List, Text } from "@mantine/core";
import { useI18nMessages } from "@ui/i18n/useI18nMessages";
import { createDescriptionValueEntries } from "../../createDescriptionValueEntries";
import { ObjectArrayCollapsibleItem } from "./ObjectArrayCollapsibleItem";
import type {
  DescribableObject,
  GenericRootData,
  GetChildObjects,
  ObjectArrayRenderOptions,
  ObjectRenderOptions,
} from "../../../ObjectDescriptionList.types";

type ListModeRenderOptions<
  T extends DescribableObject,
  RootData extends GenericRootData,
> = Exclude<ObjectArrayRenderOptions<T, RootData>, { renderAsTable: true }>;

type Props<T extends DescribableObject, RootData extends GenericRootData> = {
  valuesToRender: readonly T[];
  totalCount: number;
  rootData: RootData;
  itemRenderOptions?: ListModeRenderOptions<T, RootData>["itemRenderOptions"];
  onSubmitChange?: (
    newValue: GetChildObjects<RootData>,
    previousValue: GetChildObjects<RootData>,
  ) => void;
  listRenderOptions: ListModeRenderOptions<T, RootData>;
};

const LIST_CLASS_NAMES = {
  itemWrapper: "w-full",
  itemLabel: "w-full",
};

/** Renders an array of describable objects as collapsible list items. */
export function ObjectArrayCollapsibleList<
  T extends DescribableObject,
  RootData extends GenericRootData,
>({
  valuesToRender,
  totalCount,
  rootData,
  itemRenderOptions,
  onSubmitChange,
  listRenderOptions,
}: Readonly<Props<T, RootData>>): JSX.Element {
  const i18n = useI18nMessages();
  const { idKey, defaultExpanded, titleKey, ...primitiveOptions } =
    listRenderOptions;
  const parentRenderOptions = {
    ...primitiveOptions,
    ...itemRenderOptions,
  } as ObjectRenderOptions<DescribableObject, RootData>;
  const remainingCount = totalCount - valuesToRender.length;

  return (
    <>
      <List listStyleType="none" classNames={LIST_CLASS_NAMES}>
        {createDescriptionValueEntries(valuesToRender, idKey).map(
          ({ value: entityValue, key: entityKey }, idx) => {
            return (
              <ObjectArrayCollapsibleItem
                key={entityKey}
                entityValue={entityValue}
                label={
                  titleKey ? String(entityValue[titleKey]) : String(idx + 1)
                }
                defaultOpen={defaultExpanded}
                rootData={rootData}
                parentRenderOptions={parentRenderOptions}
                onSubmitChange={onSubmitChange}
              />
            );
          },
        )}
      </List>
      {remainingCount > 0 ? <Text>{i18n.andMore(remainingCount)}</Text> : null}
    </>
  );
}
