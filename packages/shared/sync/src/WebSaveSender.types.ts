import type { SyncChange } from "@sync/src/bindCrud/bindCrud.ts";

/** One save of the web app, as the server function `sync_apply` reads it. */
export type WebSaveRequest = Readonly<{
  /** The request format that the page sends and the server checks. */
  contract: number;
  /** The server stores a repeated request with the same ID only once. */
  operationId: string;
  /** The workspace of every change, or null for a table without workspaces. */
  workspaceId: string | null;
  changes: readonly SyncChange[];
}>;

/**
 * The function of an app that sends the saves of its web pages to `sync_apply`
 * and returns the server's answer. `Client` is the app's database client.
 *
 * Declare that one function as a constant of this type. The app's check for
 * data calls that bypass the sync layer then accepts its call of `sync_apply`.
 * It still reports every other call inside the function, and a call of
 * `sync_apply` anywhere else.
 */
export type WebSaveSender<Client> = (
  options: Readonly<{ dbClient: Client; request: WebSaveRequest }>,
) => Promise<unknown>;
