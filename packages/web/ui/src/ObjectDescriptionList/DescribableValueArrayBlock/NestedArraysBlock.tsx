import { Fieldset, Stack, Text } from "@mantine/core";
import { useI18nMessages } from "@ui/i18n/useI18nMessages";
import { useMemo } from "react";
import { ValueItemContainer } from "../ValueItemContainer";
import type {
  DescribableValueArrayRenderOptions,
  GenericRootData,
  GetChildObjects,
  NestedArrayRenderOptions,
} from "../ObjectDescriptionList.types";

type Props<T, RootData extends GenericRootData> = {
  /** Array of arrays of field values */
  values: ReadonlyArray<readonly T[]>;
  maxItemsCount?: number;
  rootData: RootData;

  /** Called when a value is edited and the changes are submitted */
  onSubmitChange?: (
    newValue: GetChildObjects<RootData>,
    previousValue: GetChildObjects<RootData>,
  ) => void;
} & NestedArrayRenderOptions<T, RootData>;

type NestedArrayEntry<T> = {
  key: string;
  collectionNumber: number;
  valueArray: readonly T[];
};

function _buildNestedArrayEntries<T>(
  valuesToRender: ReadonlyArray<readonly T[]>,
): Array<NestedArrayEntry<T>> {
  const seenCounts = new Map<string, number>();
  return valuesToRender.map((valueArray, idx) => {
    const serializedValue = JSON.stringify(valueArray);
    const duplicateNumber = seenCounts.get(serializedValue) ?? 0;
    seenCounts.set(serializedValue, duplicateNumber + 1);
    return {
      key: `${serializedValue}:${duplicateNumber}`,
      collectionNumber: idx + 1,
      valueArray,
    };
  });
}

/** Renders nested arrays block. */
export function NestedArraysBlock<T, RootData extends GenericRootData>({
  values,
  rootData,
  onSubmitChange,
  maxItemsCount,
  itemRenderOptions,
  ...primitiveRenderValueOptions
}: Props<T, RootData>): JSX.Element | null {
  const i18n = useI18nMessages();
  const valuesToRender = useMemo(() => {
    return maxItemsCount === undefined
      ? values
      : values.slice(0, maxItemsCount);
  }, [values, maxItemsCount]);

  if (valuesToRender.length === 0) {
    return null;
  }

  const remainingCount = values.length - valuesToRender.length;
  const entries = _buildNestedArrayEntries(valuesToRender);
  const arrayItemRenderOptions = {
    ...primitiveRenderValueOptions,
    ...itemRenderOptions,
  } as DescribableValueArrayRenderOptions<unknown, RootData>;

  return (
    <Stack>
      {entries.map(({ key, collectionNumber, valueArray }) => {
        return (
          <Fieldset key={key} title={i18n.collectionLabel(collectionNumber)}>
            <ValueItemContainer
              type="array"
              value={valueArray}
              rootData={rootData}
              onSubmitChange={onSubmitChange}
              {...arrayItemRenderOptions}
            />
          </Fieldset>
        );
      })}
      {remainingCount > 0 ? <Text>{i18n.andMore(remainingCount)}</Text> : null}
    </Stack>
  );
}
