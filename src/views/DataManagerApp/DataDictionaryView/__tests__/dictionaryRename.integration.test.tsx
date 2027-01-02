/**
 * Renames a dictionary on its page, then renames or deletes it again. The
 * real client and query cache run over a fake server, which records the row
 * that each save names as seen.
 */
import { ModalsProvider } from "@mantine/modals";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DataDictionaryClient } from "@/clients/dataDictionaries/DataDictionaryClient/DataDictionaryClient";
import { fireEvent, render, screen, waitFor, within } from "@/test-utils";
import { DataDictionaryActionsMenu } from "@/views/DataManagerApp/DataDictionaryView/DataDictionaryActionsMenu/DataDictionaryActionsMenu";
import { DataDictionaryNameField } from "@/views/DataManagerApp/DataDictionaryView/DataDictionaryHeader/DataDictionaryNameField/DataDictionaryNameField";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { ReactNode } from "react";

type DictionaryRow = DataDictionary.T<"DBRead">;
type SentChange = {
  kind: "update" | "delete";
  data?: Partial<DictionaryRow>;
  from: Partial<DictionaryRow>;
};

/** The parts of a database query that the client calls to read rows. */
type FakeQuery = {
  select: () => FakeQuery;
  range: () => FakeQuery;
  eq: () => FakeQuery;
  overrideTypes: () => FakeQuery;
  maybeSingle: () => { throwOnError: () => Promise<{ data: unknown }> };
  throwOnError: () => Promise<{ data: unknown[] }>;
};

const DICTIONARY_ID =
  "00000000-0000-4000-8000-000000000001" as DataDictionary.Id;

const server = vi.hoisted(() => {
  return {
    rows: [] as unknown[],
    sentChanges: [] as unknown[],
    isRefusing: false,
  };
});
const mocks = vi.hoisted(() => {
  return { notifyError: vi.fn(), notifySuccess: vi.fn() };
});

/** Saves one change the way the server function does, and answers it. */
function _applyChange(change: Readonly<SentChange>): unknown {
  if (server.isRefusing) {
    return { status: "refused", reason: "forbidden" };
  }
  server.sentChanges.push(change);
  server.rows =
    change.kind === "delete"
      ? []
      : [{ ...(server.rows[0] as DictionaryRow), ...change.data }];
  return { status: "accepted", rows: { data_dictionaries: server.rows } };
}

function _createFakeQuery(): FakeQuery {
  const query: FakeQuery = {
    select: () => {
      return query;
    },
    range: () => {
      return query;
    },
    eq: () => {
      return query;
    },
    overrideTypes: () => {
      return query;
    },
    maybeSingle: () => {
      return {
        throwOnError: async () => {
          return { data: server.rows[0] ?? null };
        },
      };
    },
    throwOnError: async () => {
      return { data: server.rows };
    },
  };
  return query;
}

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return {
          from: _createFakeQuery,
          rpc: (
            _name: "sync_apply",
            args: { p_request: { changes: SentChange[] } },
          ) => {
            return {
              throwOnError: async () => {
                return { data: _applyChange(args.p_request.changes[0]!) };
              },
            };
          },
        };
      },
    },
  };
});
vi.mock("@/utils/notifications/notify", () => {
  return mocks;
});
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace-1", slug: "acme" };
    },
  };
});
vi.mock("@tanstack/react-router", async (importOriginal) => {
  return {
    ...(await importOriginal<object>()),
    useNavigate: () => {
      return vi.fn();
    },
  };
});

/** Shows the dictionary as its page does, next to the list of dictionaries. */
function DictionaryPage(): ReactNode {
  const [dictionary] = DataDictionaryClient.useGetById({ id: DICTIONARY_ID });
  const [dictionaries] = DataDictionaryClient.useGetAll();
  return dictionary ? (
    <>
      <DataDictionaryNameField dictionary={dictionary} />
      <DataDictionaryActionsMenu dictionary={dictionary} />
      <ul aria-label="Dictionaries">
        {dictionaries?.map(({ id, name }) => {
          return <li key={id}>{name}</li>;
        })}
      </ul>
    </>
  ) : null;
}

let queryClient: QueryClient;

async function _openPage(): Promise<void> {
  render(
    <QueryClientProvider client={queryClient}>
      <ModalsProvider>
        <DictionaryPage />
      </ModalsProvider>
    </QueryClientProvider>,
  );
  await screen.findByRole("button", { name: /Edit dictionary name/ });
}

/** Types a name, saves it, and waits until every request is done. */
async function _rename(name: string): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: /Edit dictionary name/ }));
  const input = screen.getByRole("textbox");
  fireEvent.change(input, { target: { value: name } });
  fireEvent.keyDown(input, { key: "Enter" });
  await waitFor(() => {
    expect(queryClient.isMutating() + queryClient.isFetching()).toBe(0);
  });
}

async function _delete(): Promise<void> {
  fireEvent.click(
    screen.getByRole("button", { name: "More dictionary actions" }),
  );
  fireEvent.click(await screen.findByText("Delete dictionary"));
  const confirmation = await screen.findByRole("dialog");
  fireEvent.click(within(confirmation).getByRole("button", { name: "Delete" }));
  await waitFor(() => {
    expect(mocks.notifySuccess).toHaveBeenCalled();
  });
}

/** Changes the stored dictionary as a colleague's save of contents does. */
function _saveContentsAsColleague(): void {
  const row = server.rows[0] as DictionaryRow;
  server.rows = [
    { ...row, version: row.version + 1, description: "From a colleague" },
  ];
}

describe("a renamed dictionary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    server.rows = [
      {
        id: DICTIONARY_ID,
        name: "First name",
        description: null,
        workspace_id: "00000000-0000-4000-8000-000000000002",
        owner_id: "00000000-0000-4000-8000-000000000003",
        owner_profile_id: "00000000-0000-4000-8000-000000000004",
        created_from_dataset_ids: [],
        version: 1,
        created_at: "2027-01-01T00:00:00+00:00",
        updated_at: "2027-01-01T00:00:00+00:00",
      },
    ];
    server.sentChanges = [];
    server.isRefusing = false;
    queryClient = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity } },
    });
  });

  it("is renamed again from the name that the first rename saved", async () => {
    await _openPage();
    await _rename("Second name");
    await _rename("Third name");
    expect(server.sentChanges).toMatchObject([
      { from: { name: "First name" }, data: { name: "Second name" } },
      { from: { name: "Second name" }, data: { name: "Third name" } },
    ]);
  });

  it("is deleted under the name that the rename saved", async () => {
    await _openPage();
    await _rename("Second name");
    await _delete();
    expect(server.sentChanges.at(-1)).toMatchObject({
      kind: "delete",
      from: { name: "Second name" },
    });
  });

  it("is deleted as the page shows it when a colleague saved contents before the rename", async () => {
    await _openPage();
    _saveContentsAsColleague();
    await _rename("Second name");
    await _delete();
    expect(server.sentChanges.at(-1)).toMatchObject({
      kind: "delete",
      from: { name: "Second name", version: 1, description: null },
    });
  });

  it("is renamed and deleted as the page shows it when a colleague saved contents after the rename", async () => {
    await _openPage();
    await _rename("Second name");
    _saveContentsAsColleague();
    await _rename("Third name");
    await _delete();
    expect(server.sentChanges.slice(1)).toMatchObject([
      { kind: "update", from: { name: "Second name" } },
      { kind: "delete", from: { name: "Third name", version: 1 } },
    ]);
  });

  it("is renamed from its own save when a colleague set the first name again", async () => {
    await _openPage();
    await _rename("Second name");
    server.rows = [{ ...(server.rows[0] as object), name: "First name" }];
    await _rename("Third name");
    expect(server.sentChanges.at(-1)).toMatchObject({
      from: { name: "Second name" },
    });
  });

  it("is listed under its new name", async () => {
    await _openPage();
    await _rename("Second name");
    expect(
      within(screen.getByRole("list", { name: "Dictionaries" })).getByText(
        "Second name",
      ),
    ).toBeInTheDocument();
  });

  it("keeps the record of its page when a rename fails", async () => {
    await _openPage();
    server.isRefusing = true;
    await _rename("Refused name");
    expect(mocks.notifyError).toHaveBeenCalledWith({
      title: "The name was not saved",
      message:
        "You do not have permission to make this change. Ask a workspace admin for access.",
    });
    expect(
      screen.getByRole("button", { name: /Edit dictionary name/ }),
    ).toHaveTextContent("First name");
    server.isRefusing = false;
    await _rename("Second name");
    expect(server.sentChanges).toMatchObject([
      { from: { name: "First name" }, data: { name: "Second name" } },
    ]);
  });
});
