/**
 * The fake database and the records that the `ApplyOnServer` tests share. Each
 * test file mocks `AvaSupabase` itself, with `rpc` from here.
 */
import { vi } from "vitest";
import { createWidgetRdbClient } from "$/RdbCrudClient/__tests__/createWidgetRdbClient.ts";
import type { Widget } from "$/RdbCrudClient/__tests__/createWidgetRdbClient.ts";
import type { WebSaveRequest } from "@avandar/sync";

export const answer = vi.fn<(request: unknown) => unknown>();

export const rpc = vi.fn((_name: string, args: { p_request: unknown }) => {
  return {
    throwOnError: async () => {
      return { data: await answer(args.p_request) };
    },
  };
});

export const getMessage = vi.fn((reason: string) => {
  return `Sentence for ${reason}`;
});

export const checkForUpdate = vi.fn();

export const WIDGET: Widget = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Old name",
};

export function getSentRequests(): WebSaveRequest[] {
  return answer.mock.calls.map(([request]) => {
    return request as WebSaveRequest;
  });
}

/** Accepts a request, and answers with the rows that it describes. */
export function accept(request: unknown): unknown {
  const { operationId, changes } = request as WebSaveRequest;
  const rows = changes.flatMap(({ kind, key, data, from }) => {
    return kind === "delete" ? [] : [{ ...from, ...data, id: key }];
  });
  const table = changes[0]!.table;
  return {
    operationId,
    status: "accepted",
    rows: rows.length > 0 ? { [table]: rows } : {},
  };
}

export function renameWidget(): Promise<Widget> {
  return createWidgetRdbClient().update({
    from: WIDGET,
    data: { name: "New name" },
  });
}
