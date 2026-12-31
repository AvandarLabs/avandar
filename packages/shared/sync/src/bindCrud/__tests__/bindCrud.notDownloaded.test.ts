import { BindCrudTestHarness } from "@sync/src/bindCrud/__tests__/BindCrudTestHarness.ts";
import { BindCrudWireFixture } from "@sync/src/bindCrud/__tests__/BindCrudWireFixture.ts";
import { SyncBindError } from "@sync/src/bindCrud/bindCrud.ts";
import { describe, expect, it } from "vitest";

describe("bindCrud before the first download", () => {
  it("reports a table that is not on this computer yet with its own code", async () => {
    const { host } = BindCrudTestHarness.createInMemorySyncHost();
    const crud = BindCrudWireFixture.bindNoteCrud({
      ...host,
      request: async () => {
        throw Object.assign(new Error("notes is not downloaded"), {
          code: "not_downloaded",
        });
      },
    });

    const read = crud.getPage({ pageSize: 10, pageNum: 0 });

    await expect(read).rejects.toBeInstanceOf(SyncBindError);
    await expect(read).rejects.toMatchObject({
      code: "not_downloaded",
      table: "notes",
    });
  });
});
