import * as arrow from "apache-arrow";
import { describe, expect, it, vi } from "vitest";
import { createTableFromColumn } from "@/clients/DuckDbClient/duckDbArrowResults/__tests__/duckDbArrowResults.fixtures";
import { arrowTableToJS } from "@/clients/DuckDbClient/duckDbArrowResults/duckDbArrowResults";
import type { ILogger } from "@avandar/logger";

describe("arrowTableToJS", () => {
  // A list of text holds plain strings, which have no `toJSON`.
  it("returns a list of text as a plain array of strings", () => {
    const tags = arrow.vectorFromArray(
      [["blue", "green"], []],
      new arrow.List(new arrow.Field("item", new arrow.Utf8(), true)),
    );

    expect(arrowTableToJS(createTableFromColumn("tags", tags)).data).toEqual([
      { tags: ["blue", "green"] },
      { tags: [] },
    ]);
  });

  it("returns a list of 64-bit integers as plain numbers", () => {
    const doses = arrow.vectorFromArray(
      [[1n, 2n]],
      new arrow.List(new arrow.Field("item", new arrow.Int64(), true)),
    );

    expect(arrowTableToJS(createTableFromColumn("doses", doses)).data).toEqual([
      { doses: [1, 2] },
    ]);
  });

  // A per-period field's value is a list of `{ bucket, value }` structs. The
  // bucket is a calendar day, so it must not arrive as an epoch number that a
  // reader would have to read in the right time zone.
  it("returns a date inside a struct inside a list as a calendar day", () => {
    const struct = new arrow.Struct([
      new arrow.Field("bucket", new arrow.DateDay(), true),
      new arrow.Field("value", new arrow.Int64(), true),
    ]);
    const series = arrow.vectorFromArray(
      [
        [
          { bucket: new Date("2026-01-05"), value: 3n },
          { bucket: new Date("2026-02-01"), value: null },
        ],
      ],
      new arrow.List(new arrow.Field("item", struct, true)),
    );

    expect(
      arrowTableToJS(createTableFromColumn("series", series)).data,
    ).toEqual([
      {
        series: [
          { bucket: "2026-01-05", value: 3 },
          { bucket: "2026-02-01", value: null },
        ],
      },
    ]);
  });

  it("returns a NULL date inside a struct inside a list as null", () => {
    const struct = new arrow.Struct([
      new arrow.Field("bucket", new arrow.DateDay(), true),
      new arrow.Field("value", new arrow.Utf8(), true),
    ]);
    const series = arrow.vectorFromArray(
      [[{ bucket: null, value: "East" }]],
      new arrow.List(new arrow.Field("item", struct, true)),
    );

    expect(
      arrowTableToJS(createTableFromColumn("series", series)).data,
    ).toEqual([{ series: [{ bucket: null, value: "East" }] }]);
  });

  it("leaves a date inside a top-level struct as an epoch number", () => {
    const struct = new arrow.Struct([
      new arrow.Field("openedOn", new arrow.DateDay(), true),
    ]);
    const summary = arrow.vectorFromArray(
      [{ openedOn: new Date("2026-01-05") }],
      struct,
    );

    expect(
      arrowTableToJS(createTableFromColumn("summary", summary)).data,
    ).toEqual([{ summary: { openedOn: Date.UTC(2026, 0, 5) } }]);
  });

  it("returns a list field of a struct as a plain array", () => {
    const struct = new arrow.Struct([
      new arrow.Field(
        "tags",
        new arrow.List(new arrow.Field("item", new arrow.Utf8(), true)),
        true,
      ),
      new arrow.Field("count", new arrow.Int64(), true),
    ]);
    const summary = arrow.vectorFromArray(
      [{ tags: ["x", "y"], count: 2n }],
      struct,
    );

    const [row] = arrowTableToJS(
      createTableFromColumn("summary", summary),
    ).data;
    const converted = row?.summary as { tags: unknown; count: unknown };

    expect(Array.isArray(converted.tags)).toBe(true);
    expect(converted).toEqual({ tags: ["x", "y"], count: 2 });
  });

  it("returns a NULL list cell and a NULL list item as null", () => {
    const tags = arrow.vectorFromArray(
      [["blue", null], null],
      new arrow.List(new arrow.Field("item", new arrow.Utf8(), true)),
    );

    expect(arrowTableToJS(createTableFromColumn("tags", tags)).data).toEqual([
      { tags: ["blue", null] },
      { tags: null },
    ]);
  });

  it("returns a list of lists as nested plain arrays", () => {
    const grid = arrow.vectorFromArray(
      [[[1n], [2n, null]]],
      new arrow.List(
        new arrow.Field(
          "item",
          new arrow.List(new arrow.Field("item", new arrow.Int64(), true)),
          true,
        ),
      ),
    );

    expect(arrowTableToJS(createTableFromColumn("grid", grid)).data).toEqual([
      { grid: [[1], [2, null]] },
    ]);
  });

  // A list result column is described as text (below), so an epoch number in
  // it would read as a count.
  it("returns the dates in a list cell as calendar days", () => {
    const visits = arrow.vectorFromArray(
      [[new Date("2026-01-05T00:00:00Z"), new Date("2026-02-01T00:00:00Z")]],
      new arrow.List(new arrow.Field("item", new arrow.DateDay(), true)),
    );

    expect(
      arrowTableToJS(createTableFromColumn("visits", visits)).data,
    ).toEqual([{ visits: ["2026-01-05", "2026-02-01"] }]);
  });

  it("returns the timestamps in a list cell as ISO strings", () => {
    const seenAt = arrow.vectorFromArray(
      [[Date.UTC(2026, 0, 5, 10, 30)]],
      new arrow.List(
        new arrow.Field("item", new arrow.TimestampMillisecond(), true),
      ),
    );

    expect(
      arrowTableToJS(createTableFromColumn("seenAt", seenAt)).data,
    ).toEqual([{ seenAt: ["2026-01-05T10:30:00.000Z"] }]);
  });

  it("returns a whole-second time in a list cell as HH:MM:SS", () => {
    const opensAt = arrow.vectorFromArray(
      [[36_000_000_000n, 3_661_000_000n]],
      new arrow.List(
        new arrow.Field("item", new arrow.TimeMicrosecond(), true),
      ),
    );

    expect(
      arrowTableToJS(createTableFromColumn("opensAt", opensAt)).data,
    ).toEqual([{ opensAt: ["10:00:00", "01:01:01"] }]);
  });

  it("returns a fractional time in a list cell with six fraction digits", () => {
    const opensAt = arrow.vectorFromArray(
      [[36_000_500_000n, null]],
      new arrow.List(
        new arrow.Field("item", new arrow.TimeMicrosecond(), true),
      ),
    );

    expect(
      arrowTableToJS(createTableFromColumn("opensAt", opensAt)).data,
    ).toEqual([{ opensAt: ["10:00:00.500000", null] }]);
  });

  it.each([
    ["TimeSecond", new arrow.TimeSecond(), 36_000, 36_001],
    ["TimeMillisecond", new arrow.TimeMillisecond(), 36_000_000, 36_000_500],
    [
      "TimeNanosecond",
      new arrow.TimeNanosecond(),
      36_000_000_000_000n,
      36_000_500_000_000n,
    ],
  ])(
    "returns the times of a %s list cell as clock times",
    (_unitName, timeType, wholeValue, otherValue) => {
      const opensAt = arrow.vectorFromArray(
        [[wholeValue, otherValue]],
        new arrow.List(new arrow.Field("item", timeType, true)),
      );

      const [row] = arrowTableToJS(
        createTableFromColumn("opensAt", opensAt),
      ).data;

      expect((row as { opensAt: string[] }).opensAt[0]).toBe("10:00:00");
    },
  );

  it("leaves a top-level time as a number", () => {
    const opensAt = arrow.vectorFromArray(
      [36_000_000_000n],
      new arrow.TimeMicrosecond(),
    );

    expect(
      arrowTableToJS(createTableFromColumn("opensAt", opensAt)).data,
    ).toEqual([{ opensAt: 36_000_000_000 }]);
  });

  it("describes a list column as a text list without logging an error", () => {
    const errorSpy = vi.fn();
    const logger: ILogger = {
      error: errorSpy,
      warn: () => {},
      log: () => {},
      isEnabled: () => {
        return true;
      },
      setEnabled: () => {
        return logger;
      },
      appendName: () => {
        return logger;
      },
      setCallerName: () => {
        return logger;
      },
    };
    const symptoms = arrow.vectorFromArray(
      [["Rash"]],
      new arrow.List(new arrow.Field("item", new arrow.Utf8(), true)),
    );

    const result = arrowTableToJS(createTableFromColumn("Symptoms", symptoms), {
      logger,
    });

    expect(result.columns).toEqual([
      { name: "Symptoms", dataType: "varchar", isArray: true },
    ]);
    expect(errorSpy).not.toHaveBeenCalled();
  });
});
