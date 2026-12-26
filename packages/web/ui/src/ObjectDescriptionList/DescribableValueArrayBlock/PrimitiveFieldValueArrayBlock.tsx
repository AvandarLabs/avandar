import { Stack, Text } from "@mantine/core";
import { useI18nMessages } from "@ui/i18n/useI18nMessages";
import { useMemo } from "react";
import { PrimitiveValueItem } from "../PrimitiveValueItem/PrimitiveValueItem";
import { createDescriptionValueEntries } from "./createDescriptionValueEntries";
import type {
  GenericRootData,
  PrimitiveValue,
  PrimitiveValueRenderOptions,
} from "../ObjectDescriptionList.types";

type Props<T extends PrimitiveValue, RootData extends GenericRootData> = {
  values: readonly T[];
  maxItemsCount?: number;
  rootData: RootData;
} & PrimitiveValueRenderOptions<T, RootData>;

/** Renders primitive field value array block. */
export function PrimitiveFieldValueArrayBlock<
  T extends PrimitiveValue,
  RootData extends GenericRootData,
>({
  values,
  maxItemsCount,
  rootData,
  ...renderOptions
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
  const moreText =
    valuesToRender.length < values.length ? (
      <Text>{i18n.andMore(remainingCount)}</Text>
    ) : null;

  return (
    <Stack>
      {createDescriptionValueEntries(valuesToRender).map(({ value, key }) => {
        return (
          <PrimitiveValueItem
            key={key}
            value={value}
            rootData={rootData}
            {...renderOptions}
          />
        );
      })}
      {moreText}
    </Stack>
  );
}
