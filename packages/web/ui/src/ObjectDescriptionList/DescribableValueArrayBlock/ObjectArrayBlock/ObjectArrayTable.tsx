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
  ObjectKeyTransformationType,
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
  onSubmitChange?: (
    newValue: GetChildObjects<RootData>,
    previousValue: GetChildObjects<RootData>,
  ) => void;
  tableRenderOptions: TableModeRenderOptions<T, RootData>;
};

function _getHeaderKeys<
  T extends DescribableObject,
  RootData extends GenericRootData,
>({
  firstEntity,
  editable,
  itemRenderOptions,
}: {
  firstEntity: T;
  editable: boolean | undefined;
  itemRenderOptions?: ObjectRowRenderOptions<T, RootData>;
}): Array<StringKeyOf<T> | typeof ACTION_COLUMN_HEADER_KEY> {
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

type TableRenderModelOptions<
  T extends DescribableObject,
  RootData extends GenericRootData,
> = {
  valuesToRender: readonly T[];
  tableRenderOptions: TableModeRenderOptions<T, RootData>;
  itemRenderOptions?: ObjectRowRenderOptions<T, RootData>;
};

type TableRenderModel<
  T extends DescribableObject,
  RootData extends GenericRootData,
> = {
  renderTableHeader: TableModeRenderOptions<T, RootData>["renderTableHeader"];
  parentRenderOptions: AnyDescribableValueRenderOptions;
  headerKeys: Array<StringKeyOf<T> | typeof ACTION_COLUMN_HEADER_KEY>;
  rowEntries: ReturnType<typeof createDescriptionValueEntries<T>>;
  renderObjectKeyTransform: ObjectKeyTransformationType;
};

function _buildTableRenderModel<
  T extends DescribableObject,
  RootData extends GenericRootData,
>(
  options: TableRenderModelOptions<T, RootData>,
): TableRenderModel<T, RootData> {
  const { valuesToRender, tableRenderOptions, itemRenderOptions } = options;
  const { idKey, renderTableHeader, editable, ...primitiveOptions } =
    tableRenderOptions;
  return {
    renderTableHeader,
    parentRenderOptions: {
      ...primitiveOptions,
      ...itemRenderOptions,
    } as AnyDescribableValueRenderOptions,
    headerKeys: _getHeaderKeys({
      firstEntity: valuesToRender[0]!,
      editable,
      itemRenderOptions,
    }),
    rowEntries: createDescriptionValueEntries(valuesToRender, idKey),
    renderObjectKeyTransform:
      itemRenderOptions?.renderObjectKeyTransform ?? "camel-to-title-case",
  };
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
}: Readonly<Props<T, RootData>>): JSX.Element {
  const model = _buildTableRenderModel({
    valuesToRender,
    tableRenderOptions,
    itemRenderOptions,
  });

  return (
    <Table>
      <ObjectArrayTableHead
        headerKeys={model.headerKeys}
        rootData={rootData}
        renderTableHeader={model.renderTableHeader}
        renderObjectKeyTransform={model.renderObjectKeyTransform}
      />
      <Table.Tbody>
        {model.rowEntries.map(({ value: rowObject, key: rowKey }) => {
          return (
            <ObjectTableRow<T, RootData>
              key={rowKey}
              rowObject={rowObject}
              headerKeysToRender={model.headerKeys}
              rootData={rootData}
              parentRenderOptions={model.parentRenderOptions}
              itemRenderOptions={itemRenderOptions}
              onSubmitChange={onSubmitChange}
            />
          );
        })}
      </Table.Tbody>
    </Table>
  );
}
