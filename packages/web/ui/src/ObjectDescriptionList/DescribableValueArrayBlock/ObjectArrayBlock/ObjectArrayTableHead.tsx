import { Table } from "@mantine/core";
import { getObjectKeyTransformFn } from "../../getObjectKeyTransformFn";
import type {
  DescribableObject,
  GenericRootData,
  ObjectArrayRenderOptions,
  ObjectKeyTransformationType,
} from "../../ObjectDescriptionList.types";
import type { StringKeyOf } from "@avandar/utils";

const ACTION_COLUMN_HEADER_KEY = "__ACTION_COLUMN__";

type TableRenderHeader<
  T extends DescribableObject,
  RootData extends GenericRootData,
> = Extract<
  ObjectArrayRenderOptions<T, RootData>,
  { renderAsTable: true }
>["renderTableHeader"];

type Props<T extends DescribableObject, RootData extends GenericRootData> = {
  headerKeys: ReadonlyArray<StringKeyOf<T> | typeof ACTION_COLUMN_HEADER_KEY>;
  rootData: RootData;
  renderTableHeader?: TableRenderHeader<T, RootData>;
  renderObjectKeyTransform: ObjectKeyTransformationType;
};

/** Renders the table header row for `ObjectArrayTable`. */
export function ObjectArrayTableHead<
  T extends DescribableObject,
  RootData extends GenericRootData,
>({
  headerKeys,
  rootData,
  renderTableHeader,
  renderObjectKeyTransform,
}: Props<T, RootData>): JSX.Element {
  const transformKey = getObjectKeyTransformFn(renderObjectKeyTransform);

  return (
    <Table.Thead>
      <Table.Tr>
        {headerKeys.map((headerKey) => {
          if (headerKey === ACTION_COLUMN_HEADER_KEY) {
            return <Table.Th key={headerKey} />;
          }
          const customHeader = renderTableHeader?.(headerKey, rootData);
          return (
            <Table.Th key={headerKey}>
              {customHeader !== undefined
                ? customHeader
                : transformKey(headerKey)}
            </Table.Th>
          );
        })}
      </Table.Tr>
    </Table.Thead>
  );
}
