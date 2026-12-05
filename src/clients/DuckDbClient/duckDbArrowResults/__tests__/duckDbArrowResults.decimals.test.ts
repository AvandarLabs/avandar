import * as arrow from "apache-arrow";
import { describe, expect, it } from "vitest";
import {
  createAmountOrNoteColumn,
  createDecimalTable,
  createPriceMapColumn,
  createTableFromColumn,
} from "@/clients/DuckDbClient/duckDbArrowResults/__tests__/duckDbArrowResults.fixtures";
import { arrowTableToJS } from "@/clients/DuckDbClient/duckDbArrowResults/duckDbArrowResults";

describe("arrowTableToJS decimals", () => {
  it("returns a decimal value inside a struct inside a list with its scale applied", () => {
    const decimalType = new arrow.Decimal(2, 4, 128);
    const structType = new arrow.Struct([
      new arrow.Field("bucket", new arrow.DateDay(), true),
      new arrow.Field("value", decimalType, true),
    ]);
    const structData = arrow.makeData({
      type: structType,
      length: 1,
      nullCount: 0,
      children: [
        arrow.vectorFromArray([new Date("2026-01-05")], new arrow.DateDay())
          .data[0]!,
        arrow.makeData({
          type: decimalType,
          length: 1,
          nullCount: 0,
          data: new Uint32Array([225, 0, 0, 0]),
        }),
      ],
    });
    const series = arrow.makeVector(
      arrow.makeData({
        type: new arrow.List(new arrow.Field("item", structType, true)),
        length: 1,
        nullCount: 0,
        valueOffsets: new Int32Array([0, 1]),
        child: structData,
      }),
    );

    expect(
      arrowTableToJS(createTableFromColumn("series", series)).data,
    ).toEqual([{ series: [{ bucket: "2026-01-05", value: 2.25 }] }]);
  });

  it("returns a list of decimals as plain numbers", () => {
    const decimalType = new arrow.Decimal(0, 18, 128);
    const child = arrow.makeData({
      type: decimalType,
      length: 1,
      nullCount: 0,
      data: new Uint32Array([12345, 0, 0, 0]),
    });
    const prices = arrow.makeVector(
      arrow.makeData({
        type: new arrow.List(new arrow.Field("item", decimalType, true)),
        length: 1,
        nullCount: 0,
        valueOffsets: new Int32Array([0, 1]),
        child,
      }),
    );

    expect(
      arrowTableToJS(createTableFromColumn("prices", prices)).data,
    ).toEqual([{ prices: [12345] }]);
  });

  it("returns a top-level decimal with its scale applied", () => {
    // 2.25 stored as the unscaled integer 225 under scale 2.
    const price = arrow.makeVector(
      arrow.makeData({
        type: new arrow.Decimal(2, 4, 128),
        length: 2,
        nullCount: 0,
        data: new Uint32Array([225, 0, 0, 0, 5, 0, 0, 0]),
      }),
    );

    expect(arrowTableToJS(createTableFromColumn("price", price)).data).toEqual([
      { price: 2.25 },
      { price: 0.05 },
    ]);
  });

  it("returns a decimal inside a list with its scale applied", () => {
    const decimalType = new arrow.Decimal(2, 4, 128);
    const child = arrow.makeData({
      type: decimalType,
      length: 1,
      nullCount: 0,
      data: new Uint32Array([225, 0, 0, 0]),
    });
    const prices = arrow.makeVector(
      arrow.makeData({
        type: new arrow.List(new arrow.Field("item", decimalType, true)),
        length: 1,
        nullCount: 0,
        valueOffsets: new Int32Array([0, 1]),
        child,
      }),
    );

    expect(
      arrowTableToJS(createTableFromColumn("prices", prices)).data,
    ).toEqual([{ prices: [2.25] }]);
  });

  // Adding the decimal's high and low halves as floats leaves this one a
  // float step off, as -4.6828959999999995.
  it("returns a negative decimal at scale 6 as the exact nearest number", () => {
    const table = createDecimalTable("balance", {
      scale: 6,
      unscaledValues: [-4682896n],
    });

    expect(arrowTableToJS(table).data).toEqual([{ balance: -4.682896 }]);
  });

  it("returns a decimal whose whole part exceeds 2^53 as the nearest number", () => {
    const table = createDecimalTable("total", {
      scale: 2,
      unscaledValues: [12345678901234567890123n],
    });

    expect(arrowTableToJS(table).data).toEqual([
      { total: Number("123456789012345678901.23") },
    ]);
  });

  it("returns the decimals in a map with their scale applied", () => {
    const prices = createPriceMapColumn();

    expect(
      arrowTableToJS(createTableFromColumn("prices", prices)).data,
    ).toEqual([{ prices: { a: 2.25, b: 0.05 } }]);
  });

  it("returns the decimals in a map inside a list with their scale applied", () => {
    const prices = createPriceMapColumn();
    const priceLists = arrow.makeVector(
      arrow.makeData({
        type: new arrow.List(new arrow.Field("item", prices.type, true)),
        length: 1,
        nullCount: 0,
        valueOffsets: new Int32Array([0, 1]),
        child: prices.data[0]!,
      }),
    );

    expect(
      arrowTableToJS(createTableFromColumn("priceLists", priceLists)).data,
    ).toEqual([{ priceLists: [{ a: 2.25, b: 0.05 }] }]);
  });

  it("returns a union's decimal member with its scale applied and its other members as they are", () => {
    const amountOrNote = createAmountOrNoteColumn();

    expect(
      arrowTableToJS(createTableFromColumn("amountOrNote", amountOrNote)).data,
    ).toEqual([{ amountOrNote: 2.25 }, { amountOrNote: "pending" }]);
  });
});
