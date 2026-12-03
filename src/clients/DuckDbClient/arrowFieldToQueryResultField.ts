import * as arrow from "apache-arrow";
import { Logger } from "@/utils/Logger";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { ILogger } from "@avandar/logger";

const ARROW_TYPE_TO_DATA_TYPE: ReadonlyMap<
  arrow.Type,
  QueryResult.Column["dataType"]
> = new Map([
  [arrow.Type.Date, "date"],
  [arrow.Type.DateDay, "date"],
  [arrow.Type.DateMillisecond, "date"],
  [arrow.Type.Time, "time"],
  [arrow.Type.TimeSecond, "time"],
  [arrow.Type.TimeMillisecond, "time"],
  [arrow.Type.TimeMicrosecond, "time"],
  [arrow.Type.TimeNanosecond, "time"],
  [arrow.Type.Timestamp, "timestamp"],
  [arrow.Type.TimestampSecond, "timestamp"],
  [arrow.Type.TimestampMillisecond, "timestamp"],
  [arrow.Type.TimestampMicrosecond, "timestamp"],
  [arrow.Type.TimestampNanosecond, "timestamp"],
  [arrow.Type.Float, "double"],
  [arrow.Type.Float16, "double"],
  [arrow.Type.Float32, "double"],
  [arrow.Type.Float64, "double"],
  [arrow.Type.Decimal, "double"],
  [arrow.Type.Int, "bigint"],
  [arrow.Type.Int8, "bigint"],
  [arrow.Type.Int16, "bigint"],
  [arrow.Type.Int32, "bigint"],
  [arrow.Type.Int64, "bigint"],
  [arrow.Type.Uint8, "bigint"],
  [arrow.Type.Uint16, "bigint"],
  [arrow.Type.Uint32, "bigint"],
  [arrow.Type.Uint64, "bigint"],
  [arrow.Type.Bool, "boolean"],
  [arrow.Type.Utf8, "varchar"],
  [arrow.Type.LargeUtf8, "varchar"],
]);

const UNHANDLEABLE_ARROW_TYPES: ReadonlySet<arrow.Type> = new Set([
  arrow.Type.NONE,
  arrow.Type.Null,
  arrow.Type.Binary,
  arrow.Type.Interval,
  arrow.Type.Struct,
  arrow.Type.Union,
  arrow.Type.FixedSizeBinary,
  arrow.Type.FixedSizeList,
  arrow.Type.Map,
  arrow.Type.Duration,
  arrow.Type.LargeBinary,
  arrow.Type.Dictionary,
  arrow.Type.DenseUnion,
  arrow.Type.SparseUnion,
  arrow.Type.IntervalDayTime,
  arrow.Type.IntervalYearMonth,
  arrow.Type.DurationSecond,
  arrow.Type.DurationMillisecond,
  arrow.Type.DurationMicrosecond,
  arrow.Type.DurationNanosecond,
]);

/**
 * Whether a field holds dictionary-encoded text, which is how DuckDB sends an
 * `ENUM` column, such as an ordered list's converted labels.
 */
function _isDictionaryOfText(type: arrow.DataType): boolean {
  return (
    arrow.DataType.isDictionary(type) &&
    (arrow.DataType.isUtf8(type.dictionary) ||
      arrow.DataType.isLargeUtf8(type.dictionary))
  );
}

/** Converts an Arrow schema field to a query result column descriptor. */
export function arrowFieldToQueryResultField(
  field: arrow.Field<arrow.DataType>,
  { logger = Logger }: { logger?: ILogger } = {},
): QueryResult.Column {
  // A LIST column renders as text wherever a result is shown, and is marked
  // so the controls that would put its values into SQL can refuse it.
  if (field.type.typeId === arrow.Type.List) {
    return { name: field.name, dataType: "varchar", isArray: true };
  }
  // An ENUM's labels are text wherever a result is shown or filtered.
  if (_isDictionaryOfText(field.type)) {
    return { name: field.name, dataType: "varchar" };
  }
  const typeId = field.type.typeId;
  const mappedDataType = ARROW_TYPE_TO_DATA_TYPE.get(typeId);
  if (mappedDataType !== undefined) {
    return { name: field.name, dataType: mappedDataType };
  }
  if (UNHANDLEABLE_ARROW_TYPES.has(typeId)) {
    logger.error("Unhandleable arrow type", { typeId });
  } else {
    logger.error("Unknown arrow type", { typeId });
  }
  return { name: field.name, dataType: "varchar" };
}
