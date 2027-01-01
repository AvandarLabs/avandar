import { BindCrudTestHarness } from "@sync/src/bindCrud/__tests__/BindCrudTestHarness.ts";
import { BindCrudWireFixture } from "@sync/src/bindCrud/__tests__/BindCrudWireFixture.ts";
import { SyncBindError } from "@sync/src/bindCrud/bindCrud.ts";
import { describe, expect, it } from "vitest";

describe("bindCrud when the store on this computer fails", () => {
  it.each(["storage_full", "storage_damaged"])(
    "reports %s with its own code",
    async (code) => {
      const { host } = BindCrudTestHarness.createInMemorySyncHost();
      const crud = BindCrudWireFixture.bindNoteCrud({
        ...host,
        request: async () => {
          throw Object.assign(new Error("the store failed"), { code });
        },
      });

      const read = crud.getPage({ pageSize: 10, pageNum: 0 });

      await expect(read).rejects.toBeInstanceOf(SyncBindError);
      await expect(read).rejects.toMatchObject({ code, table: "notes" });
    },
  );
});
