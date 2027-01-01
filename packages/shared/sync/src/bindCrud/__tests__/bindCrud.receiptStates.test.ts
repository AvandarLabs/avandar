import { beginIntention, noop } from "@avandar/utils";
import {
  BindCrudWireFixture,
  TEST_INDIVIDUAL_ID,
  TEST_WORKSPACE_ID,
} from "@sync/src/bindCrud/__tests__/BindCrudWireFixture.ts";
import { describe, expect, it } from "vitest";
import type { Intention } from "@avandar/utils";
import type {
  SyncOperationState,
  SyncReceipt,
  SyncRow,
} from "@sync/src/bindCrud/bindCrud.types.ts";

/** Inserts a note into a host that has its operation in `state` already. */
function _insertNoteAgain(
  options: Readonly<{
    intention: Intention;
    state: SyncOperationState;
    rows: readonly SyncRow[];
  }>,
): Promise<unknown> {
  const { intention, state, rows } = options;
  const notes = BindCrudWireFixture.bindNoteCrud({
    request: async (): Promise<SyncReceipt> => {
      const { operationId } = intention;
      return { operationId, seq: 1, state, changeSeq: 1, rows };
    },
    observe: () => {
      return noop;
    },
  });
  return notes.insert({
    data: {
      workspace_id: TEST_WORKSPACE_ID,
      parent_id: TEST_INDIVIDUAL_ID,
      author_id: TEST_INDIVIDUAL_ID,
      body: null,
      body_text: "called the clinic",
      body_schema_version: 1,
      deleted_at: null,
    },
    intention,
  });
}

describe("bindCrud when an insert is repeated", () => {
  it.each(["waiting", "sending", "accepted", "blocked"] as const)(
    "counts an operation that is %s as saved",
    async (state) => {
      const intention = beginIntention();
      const row = { id: intention.recordId, body_text: "called the clinic" };

      await expect(
        _insertNoteAgain({ intention, state, rows: [row] }),
      ).resolves.toEqual(row);
    },
  );

  it.each([
    { contents: "no row", rows: [] },
    { contents: "the row of another save", rows: [{ id: TEST_INDIVIDUAL_ID }] },
  ])(
    "reports a refused operation with its own code when the receipt holds $contents",
    async ({ rows }) => {
      const intention = beginIntention();

      await expect(
        _insertNoteAgain({ intention, state: "refused", rows }),
      ).rejects.toMatchObject({
        name: "SyncBindError",
        code: "operation_refused",
        operationId: intention.operationId,
        table: "notes",
      });
    },
  );
});
