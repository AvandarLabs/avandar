import { objectKeys } from "@avandar/utils";
import { Table } from "@mantine/core";
import { getOrderedKeys } from "../../gerOrderedKeys/getOrderedKeys";
import { createDescriptionValueEntries } from "../createDescriptionValueEntries";
import { ObjectArrayTableHead } from "./ObjectArrayTableHead";
import { ObjectTableRow } from "./ObjectTableRow";
import type {
  AnyDescribableValueRenderOptions,
  DescribableObject,
  GenericRootData,
  GetChildObjects,
  ObjectArrayRenderOptions,
  ObjectRowRenderOptions,
} from "../../ObjectDescriptionList.types";
import type { StringKeyOf } from "@avandar/utils";

const DEFAULT_EXCLUDE_KEYS_PATTERN = "_";
const ACTION_COLUMN_HEADER_KEY = "__ACTION_COLUMN__";

type TableModeRenderOptions<
  T extends DescribableObject,
  RootData extends GenericRootData,
> = Extract<ObjectArrayRenderOptions<T, RootData>, { renderAsTable: true }>;

type Props<T extends DescribableObject, RootData extends GenericRootData> = {
  valuesToRender: readonly T[];
  rootData: RootData;
  itemRenderOptions?: ObjectRowRenderOptions<T, RootData>;
  onSubmitChange?: (newValue: GetChildObjects<RootData>) => void;
  tableRenderOptions: TableModeRenderOptions<T, RootData>;
};

function _getHeaderKeys<
  T extends DescribableObject,
  RootData extends GenericRootData,
>(
  firstEntity: T,
  editable: boolean | undefined,
  itemRenderOptions?: ObjectRowRenderOptions<T, RootData>,
): Array<StringKeyOf<T> | typeof ACTION_COLUMN_HEADER_KEY> {
  const {
    includeKeys = [],
    excludeKeys = [],
    excludeKeysPattern = DEFAULT_EXCLUDE_KEYS_PATTERN,
  } = itemRenderOptions ?? {};
  const headerKeys = getOrderedKeys({
    allKeys: objectKeys(firstEntity),
    includeKeys,
    excludeKeys,
    excludeKeysPattern,
  });
  return editable ? [...headerKeys, ACTION_COLUMN_HEADER_KEY] : headerKeys;
}

/** Renders an array of describable objects as a Mantine `Table`. */
export function ObjectArrayTable<
  T extends DescribableObject,
  RootData extends GenericRootData,
>({
  valuesToRender,
  rootData,
  itemRenderOptions,
  onSubmitChange,
  tableRenderOptions,
}: Props<T, RootData>): JSX.Element {
  const { idKey, renderTableHeader, editable, ...primitiveOptions } =
    tableRenderOptions;
  const parentRenderOptions = {
    ...primitiveOptions,
    ...itemRenderOptions,
  } as AnyDescribableValueRenderOptions;
  const headerKeys = _getHeaderKeys(
    valuesToRender[0]!,
    editable,
    itemRenderOptions,
  );
  const rowEntries = createDescriptionValueEntries(valuesToRender, idKey);

  return (
    <Table>
      <ObjectArrayTableHead
        headerKeys={headerKeys}
        rootData={rootData}
        renderTableHeader={renderTableHeader}
        renderObjectKeyTransform={
          itemRenderOptions?.renderObjectKeyTransform ?? "camel-to-title-case"
        }
      />
      <Table.Tbody>
        {rowEntries.map(({ value: rowObject, key: rowKey }) => {
          return (
            <ObjectTableRow<T, RootData>
              key={rowKey}
              rowObject={rowObject}
              headerKeysToRender={headerKeys}
              rootData={rootData}
              parentRenderOptions={parentRenderOptions}
              itemRenderOptions={itemRenderOptions}
              onSubmitChange={onSubmitChange}
            />
          );
        })}
      </Table.Tbody>
    </Table>
  );
}
