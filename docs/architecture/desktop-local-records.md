# Records that stay on this computer

Some data never goes to the server: privacy logs, chats, drafts that were not
sent, and the files of datasets that a person keeps local. This document says
where each kind lives, who owns it, and what clearing it does.

## The parts

| Part | Where | What it does |
| --- | --- | --- |
| `createLocalCrudClient` | `packages/shared/sync/src/createLocalCrudClient.ts` | Creates a client with the usual reads and writes. It has no transport, so a write reaches neither the change queue nor the server. |
| `LocalStore` | `packages/shared/sync/src/LocalStore.types.ts` | The calls a store offers: `read`, `write`, `update`, `list`, `remove` and `removeAll`. Every call names a project, a person and optionally a workspace. A store that can answer without waiting also has `readNow`. |
| `createDexieLocalStore` | `src/clients/localRecords/createDexieLocalStore.ts` | The store of the web app, over the Dexie tables. |
| `LocalRecords` | `packages/shared/sync/core/src/local_records.rs` | The store for the desktop app, over the person's SQLite files. It offers the same calls. The desktop app does not call it yet. |
| `createBrowserStorageLocalStore` | `src/clients/localRecords/createBrowserStorageLocalStore/createBrowserStorageLocalStore.ts` | The web app's store of chats and drafts, over the browser's local storage. It has `readNow`. |
| `createLocalRecordCache` | `src/clients/localRecords/createLocalRecordCache.ts` | Lets a screen read one person's records of one workspace while it renders, over a store that answers later. |
| `LocalRecordCaches` | `src/clients/localRecords/LocalRecordCaches.ts` | The caches of the chats and drafts that screens show. Every store of chats goes through it. |
| `getLocalStore` | `src/clients/localRecords/getLocalStore.ts` | Returns the store for the person the app shows as signed in. |
| `SignedInPerson` | `src/clients/localRecords/SignedInPerson.ts` | Remembers that person. `useAuth` writes it together with the user it returns. |
| `LocalRecordQueries` | `src/clients/localRecords/LocalRecordQueries.ts` | Forgets cached answers when somebody else signs in, and keeps them out of the persisted query cache. |

A record's key is `<model name>/<row ID>`. Listing with the prefix
`<model name>/` returns the records of one model.

## Changing a record

- `createLocalCrudClient` changes a record through the store's `update`, which
  reads and writes in one step. Another tab or window cannot change or delete
  the record in between, so a change never undoes theirs. In the browser that
  step is one Dexie transaction, and in the SQLite files one transaction.
- One client runs the changes to a record in the order in which they were
  requested. Clearing waits for the changes requested before it, and later
  changes wait for the clear.
- Writing a whole row replaces the stored one. Only an update keeps the
  columns that it does not name.
- An update cannot move a record to another workspace. The client refuses it
  with `unsupported_operation`, whichever store is behind it.

## Chats and drafts

Chat screens read their records while they render, and a store can take time to
answer. `LocalRecordCaches` therefore keeps one cache per person and workspace.

- Open the cache with `useLocalRecords` and wait for `ready`. Until then a
  missing record is not known to be missing. The chat panel shows a loader and
  the case composer a placeholder. Neither shows an empty history. "New chat"
  and "New case type" are disabled.
- A change can be made while the records load, for example when a post finishes.
  `ready` comes only after it was stored or refused, so a read never returns the
  value before it.
- `failed` means that the storage cannot be read. The chat panel and the case
  composer say so and offer to try again. The panel creates no new list of
  chats, and the composer offers no box to write in, because either would
  replace what is stored. "New chat" stays disabled, and "New case type" only
  opens the panel, where the retry is. After a retry that works, the stored
  draft is back.
- The case composer has a box of its own for each person, workspace and case, and
  for when nobody is signed in. Text typed before a change is saved for its
  author. A post that finishes later removes only its author's draft, and a post
  that fails keeps it. A box that was opened again in the meantime empties
  itself if it still holds the posted text, unless it is sending.
- The draft of a case comment also keeps what its last post sent, so the same
  text is posted once. See [Posting an update once](case-activity-architecture.md#posting-an-update-once).
- The cache forgets its records when no screen shows them any more. A load that
  finishes after the person or the workspace changed is dropped with it.
- Changes reach the store in the order in which they were made. A change that
  the store refuses is logged, and its text stays readable until the person
  leaves the workspace. It does not survive a restart. The log names no chat,
  person or text, because somebody else can be signed in by then.
- Each cache has a store that is open for its own person. A chat that is saved
  while somebody else signs in is still saved for its author.
- A change to a record whose cache is closed, for example a dashboard that was
  saved after the person left the workspace, reads the stored value first.
- In the browser, local storage answers at once, so nothing is loaded or copied.
  Every read sees what other tabs wrote. A text that this tab could not store
  is shown only until another tab changes the same record.

`saveThread` and `restoreThread` in `chatSessionLifecycleHelpers.ts` save and
return one chat: its messages, its open question or case type, and what was
attached. The owner names the project, person, workspace, chat and composer.

- The open question and the proposed case type are stored as soon as they change
  in the panel. `ChatThreadStore.replaceCards` changes only these two, only in a
  chat that is already stored, and only while the chat still holds the value
  that is being replaced. A newer one from another tab stays.
- Creating a proposed case type belongs to the person and the chat where it
  started. When it succeeds, the proposal goes from that chat, whichever chat is
  open and whoever is signed in by then. A different proposal stays, and so does
  the proposal when creating it fails.
- A clarification answer keeps the text that was sent. The label that the person
  chose is beside it, in the message's `metadata.custom`, for display only.
- A consent decision keeps its outcome and the approved wording. Anything else
  that came with an approval is removed before the message is stored, and a
  decision that is not valid is removed whole. Approval handles,
  acknowledgements and secrets stay in memory.
- A dashboard card is part of its message. What the person did with it is in
  `AgentDashboardCardStore`, so a card without a status is still open.

## Who owns a record

- A record belongs to one person of one project. It can also belong to one
  workspace.
- A store is open for one person. It refuses to write for anybody else, and it
  never returns their records.
- The person is the one the app shows as signed in, not the one the session
  names. An expired session names nobody while the computer is offline, and
  the person must still see their own log.
- While nobody is signed in, lists are empty and writes are refused.
- A browser database belongs to one web address, and so to one project. Its
  rows do not name a project.
- Clarification entries written before they named a person stay in the
  database. Nobody can be shown to own them, so nobody sees them.

### Dataset files are shared by key in the browser

A browser keeps one `LocalDataset` row per dataset, and that row can hold the
only copy of the file. When two people use one browser, the second can open a
dataset whose row names the first. Reading, changing and removing such a row
by its ID therefore ignores who stored it. The server decides which datasets a
person can open. A list still returns only the person's own rows.

The limit on cached source files counts the rows that a list returns, so it
applies to each person.

### The SQLite files of a person

On the desktop each person of a project has their own files: one for the
account and one for each workspace. The synced tables use the same files.

- A record that names a workspace is in that workspace's file. Any other record
  is in the account file. Deleting a workspace's folder deletes its records.
- With one file per workspace, a key is unique only within its file. Writing a
  row under a key that another workspace's file holds adds a second record. In
  the browser a key is unique in the whole database.
- Both files keep local records in one table, `local_records`, with a key and
  a JSON value. The queue of changes and the catalog of synced tables do not
  know that table.
- Whoever opens the store passes the path of the account file and of every
  workspace file on this computer, not only the active workspace. Listing and
  clearing without a workspace reach exactly those files.
- A call for a workspace that was not passed fails. A file that does not exist
  yet holds no records. A file that cannot be read is an error, never an empty
  list.
- A stored value that is not valid JSON is an error, never a missing record. A
  client cannot replace it, not even with a whole row, because `update` reads
  the current value first. Only the store's `write`, `remove` and `removeAll`
  work on it.
- The table refuses bytes. `LocalDataset` holds the ID of a file in place of
  its Parquet data and its original file. `createLocalCrudClient` swaps the
  bytes for that ID through the store's `files`.
- Files are saved before the record that names them. When the record is
  deleted, they are deleted first, so a deletion that failed can be tried
  again. A crash, or a replaced file that cannot be deleted, can leave a file
  that no record names. The change itself is saved.

## Clearing and retention

- "Clear log" in the privacy settings deletes the person's consent decisions
  in every workspace on this computer. It leaves other people's decisions, and
  the logs on other devices.
- In the SQLite files, a deleted record is also overwritten in the database
  file, and the write-ahead log is emptied. While another connection reads the
  file, the log cannot be emptied. The deleted text then stays in it until a
  later checkpoint, for example that of the next deletion.
- Each file is cleared on its own. If one fails, the others are still cleared,
  the call reports the failure, and clearing again finishes the work.
- When a workspace opens, `useSyncLocalDatasets` deletes the person's local
  datasets that the server no longer lists. It asks the server itself. A cached
  list can be older than a dataset whose only copy is here. The server lists
  what the person may open, so losing access to a dataset also deletes its local
  copy. Without an answer from the server for that person, and in the desktop
  app, it deletes nothing. A failure is logged, and opening the workspace again
  repeats the work.
- That request also names a random workspace, so that the service worker cannot
  answer it with an old list. In the browser each one leaves an answer in the
  service worker's cache that is never used again. The cache drops an answer
  after seven days, or earlier when it holds more than 500.
- The consent log shows the last 90 days. The clarification log shows every
  entry of a workspace. Neither deletes old entries.

## Where each table lives

| Table | Kind | Why |
| --- | --- | --- |
| `ConsentAuditEntry` | Local record | The privacy log. It exists only here. |
| `ClarificationAuditEntry` | Local record | The log of questions the assistant asked. It exists only here. |
| `LocalDataset` | Dataset bytes | The Parquet data and original file of a dataset, with their import state. It can be the only copy. |
| `LocalDatasetEntry` | Dataset bytes | An earlier name of `LocalDataset`. The table is still declared, and nothing reads or writes it. |
| `LocalPublicDataset` | Cache that can be rebuilt | Copies of published dashboard data. The server has the original. |
| `RelationCacheEntry` | Cache that can be rebuilt | Describes a cached query source. |
| `RelationCachePayload` | Cache that can be rebuilt | The data of that query source. |
| `meta` | Database bookkeeping | The version of the browser database. |

`deleteObsoleteIndexedDBs` deletes databases that the app no longer uses.

## Other browser storage

| Storage | Kind | What it holds |
| --- | --- | --- |
| `ChatThreadStore` | Local record | One conversation, by workspace, person and session. |
| `ChatSessionStore` | Local record | The list of a person's conversations. |
| `AgentDashboardCardStore` | Local record | What a person did with the dashboard cards the assistant proposed in a conversation. |
| `ChatContextTrayStore` | Local record | What a person attached to a conversation. |
| `CaseActivityDraftStorage` | Local record | A case comment that was not sent yet, and what its last post sent. |
| `DataAgentDatasetCache` | Cache that can be rebuilt | Dataset descriptions for the assistant, for one tab. |
| `OfflineChatSchemaCache` | Cache that can be rebuilt | Table descriptions for the offline assistant, for one tab. |
| Persisted React Query cache | Cache that can be rebuilt | Server answers, for offline use. Answers from local records are left out. |
| `LocalChatModelStore` | Model assets | Which offline assistant models were downloaded. |
| `OfflineModeStore` | Device setting | Whether the offline assistant is on. |
| `useLanguagePreference` | Device setting | The language of a workspace. |
| `ChatPanelProvider` | Device setting | Whether the assistant panel is open. |
| `DataAgentFeature` | Device setting | Whether the data agent is on. |
| `ChromePanelState` | Device setting | Which map panels are collapsed, under `ava:gis:chrome-panels`. |
| `aiPanelAutoOpened` | Tab state | Whether the assistant panel already opened by itself. Signing out clears it. |
| `SessionRecovery` | Tab state | When the app last tried to recover from a broken session. |
| `SavedWait` | Tab state | How often this tab has tried to load a newer version of the web app, and when it last tried. |

The Data Explorer stores nothing here. Its open query and chart are in the page's address, so a reload keeps them and a new window starts empty.

The five local records are behind `createBrowserStorageLocalStore`, under these
names. Changing a name hides what people have stored under it. `W`, `P`, `S` and
`C` stand for the IDs of the workspace, person, session and case.

| Record key | Name in local storage |
| --- | --- |
| `ChatSessionIndex/index` | `ava.chat.sessions.W.P` |
| `ChatThread/S` | `ava.chat.thread.W.P.S` |
| `ChatThread/legacy` | `ava.chat.thread.W.P`, from before chats had a list |
| `ChatContextTray/S` | `ava.chat.tray.W.P.S` |
| `ChatContextTray/legacy` | `ava.chat.context.W.P`, from before chats had a list |
| `AgentDashboardCards/S` | `ava.chat.dashboardCards.W.P.S` |
| `CaseActivityDraft/C` | `ava:case-activity-draft:P:W:C` |

The rest still call browser storage directly. Only the storage behind a declared
`LocalStore` is registered in the data access inventory.

## Adding a kind of local record

1. Give the model a column that names the person, and add a Dexie table with an
   index on `userId`.
2. Add the model to `IS_SHARED_BY_KEY` in
   `src/clients/localRecords/dexieLocalTableHelpers.ts`.
3. Create the client with `createLocalCrudClient` and `getLocalStore()`.
4. Add the client to `LocalRecordQueries` if screens read it through query
   hooks.
5. Add the table to this document. A test fails while it is missing.

A kind that a screen reads while it renders goes into `STORAGE_NAMES` in
`src/clients/localRecords/browserStorageNameHelpers.ts` instead. Read and change it
through `LocalRecordCaches`.
