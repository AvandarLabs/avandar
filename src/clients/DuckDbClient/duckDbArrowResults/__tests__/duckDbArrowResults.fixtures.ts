import * as arrow from "apache-arrow";

const DECIMAL_WORD_INDICES = [0, 1, 2, 3] as const;

/** Builds a one-column Arrow table, typed as `arrowTableToJS` accepts it. */
export function createTableFromColumn(
  name: string,
  column: arrow.Vector,
): arrow.Table<Record<string, arrow.DataType>> {
  return new arrow.Table({ [name]: column });
}

/**
 * Builds a one-column table of `Decimal(38, scale)` values from their
 * unscaled integers, as DuckDB stores them: `-4682896n` at scale 6 is
 * `-4.682896`.
 */
export function createDecimalTable(
  name: string,
  options: Readonly<{ scale: number; unscaledValues: readonly bigint[] }>,
): arrow.Table<Record<string, arrow.DataType>> {
  const words = new Uint32Array(options.unscaledValues.length * 4);
  options.unscaledValues.forEach((unscaledValue, index) => {
    // Two's complement over 128 bits, little-endian in four 32-bit words.
    const unsignedValue = BigInt.asUintN(128, unscaledValue);
    DECIMAL_WORD_INDICES.forEach((wordIndex) => {
      words[index * 4 + wordIndex] = Number(
        (unsignedValue >> BigInt(wordIndex * 32)) & 0xffffffffn,
      );
    });
  });
  const column = arrow.makeVector(
    arrow.makeData({
      type: new arrow.Decimal(options.scale, 38, 128),
      length: options.unscaledValues.length,
      nullCount: 0,
      data: words,
    }),
  );
  return createTableFromColumn(name, column);
}

/** `DECIMAL(4,2)`, the type of every decimal these tests store. */
const PRICE_TYPE = new arrow.Decimal(2, 4, 128);

/**
 * Builds a one-row column holding `MAP {'a': 2.25, 'b': 0.05}`, as DuckDB
 * exports a `MAP(VARCHAR, DECIMAL(4,2))`: one `entries` struct of `key` and
 * `value`.
 */
export function createPriceMapColumn(): arrow.Vector {
  const entriesType = new arrow.Struct([
    new arrow.Field("key", new arrow.Utf8(), false),
    new arrow.Field("value", PRICE_TYPE, true),
  ]);
  const keys = arrow.makeData({
    type: new arrow.Utf8(),
    length: 2,
    nullCount: 0,
    valueOffsets: new Int32Array([0, 1, 2]),
    data: new TextEncoder().encode("ab"),
  });
  const values = arrow.makeData({
    type: PRICE_TYPE,
    length: 2,
    nullCount: 0,
    data: new Uint32Array([225, 0, 0, 0, 5, 0, 0, 0]),
  });
  const entries = arrow.makeData({
    type: entriesType,
    length: 2,
    nullCount: 0,
    children: [keys, values],
  });
  return arrow.makeVector(
    arrow.makeData({
      type: new arrow.Map_(new arrow.Field("entries", entriesType, false)),
      length: 1,
      nullCount: 0,
      valueOffsets: new Int32Array([0, 2]),
      child: entries,
    }),
  );
}

/**
 * Builds a two-row column of `UNION(amount DECIMAL(4,2), note VARCHAR)`, as
 * DuckDB exports a union: a sparse union whose first row is the amount 2.25
 * and whose second is the note `pending`.
 */
export function createAmountOrNoteColumn(): arrow.Vector {
  const amounts = arrow.makeData({
    type: PRICE_TYPE,
    length: 2,
    nullCount: 0,
    data: new Uint32Array([225, 0, 0, 0, 0, 0, 0, 0]),
  });
  const notes = arrow.makeData({
    type: new arrow.Utf8(),
    length: 2,
    nullCount: 0,
    valueOffsets: new Int32Array([0, 0, 7]),
    data: new TextEncoder().encode("pending"),
  });
  return arrow.makeVector(
    arrow.makeData({
      type: new arrow.SparseUnion(
        [0, 1],
        [
          new arrow.Field("amount", PRICE_TYPE, true),
          new arrow.Field("note", new arrow.Utf8(), true),
        ],
      ),
      length: 2,
      nullCount: 0,
      typeIds: new Int8Array([0, 1]),
      children: [amounts, notes],
    }),
  );
}
