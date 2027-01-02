/** Saves of the web app are accepted by their declaration, never by place. */
import { afterEach, describe, expect, it } from "vitest";
import { CoverageFixtures } from "$/sync/__tests__/CoverageFixtures.ts";
import { checkCoverage, inventory } from "$/sync/checkCoverage.ts";

const SENDER_TYPE = 'import type { WebSaveSender } from "@avandar/sync";';
const DECLARED_SENDER = `${SENDER_TYPE}
  const _send: WebSaveSender<Client> = async ({ dbClient, request }) => {
    return dbClient.rpc("sync_apply", { p_request: request });
  };`;
const RAW_SENDER = `export function sendRaw(dbClient, request) {
  return dbClient.rpc("sync_apply", { p_request: request });
}`;

/** Lists which function makes each call, its target and its kind. */
function _inventoryOf(files: Readonly<Record<string, string>>): string[][] {
  return inventory(CoverageFixtures.create(files)).map((site) => {
    return [site.file, site.symbol, site.target, site.kind];
  });
}

describe("saves that the web app sends", () => {
  afterEach(CoverageFixtures.removeAll);

  it.each([
    DECLARED_SENDER,
    `import type { WebSaveSender as Sender } from "@avandar/sync";
      export const _send: Sender<Client> = ({ dbClient, request }) => {
        return dbClient.rpc("sync_apply", { request }).throwOnError();
      };`,
  ])("registers the save inside a declared sender in %s", (source) => {
    const root = CoverageFixtures.create({ "src/saves/send.ts": source });
    const sites = inventory(root);

    expect(sites).toEqual([
      expect.objectContaining({
        symbol: "_send",
        method: "rpc",
        target: "sync_apply",
        kind: "registered",
        transport: "supabase",
      }),
    ]);
    expect(() => {
      checkCoverage(sites, []);
    }).not.toThrow();
  });

  it("still reports a raw save beside a sender and in another file", () => {
    const files = {
      "src/saves/send.ts": `${DECLARED_SENDER}\n${RAW_SENDER}`,
      "src/views/send.ts": RAW_SENDER,
    };

    expect(_inventoryOf(files)).toEqual([
      ["src/saves/send.ts", "_send", "sync_apply", "registered"],
      ["src/saves/send.ts", "sendRaw", "sync_apply", "procedure"],
      ["src/views/send.ts", "sendRaw", "sync_apply", "procedure"],
    ]);
  });

  it("rejects a raw save that is not in the exception list", () => {
    const root = CoverageFixtures.create({ "src/views/send.ts": RAW_SENDER });

    expect(() => {
      checkCoverage(inventory(root), []);
    }).toThrow(/unclassified procedure at src\/views\/send\.ts.*sync_apply/);
  });

  it.each([
    `import type { WebSaveSender } from "./other";`,
    "type WebSaveSender<Client> = (options: unknown) => Promise<unknown>;",
  ])("still reports a save whose sender type comes from %s", (type) => {
    const source = DECLARED_SENDER.replace(SENDER_TYPE, type);

    expect(_inventoryOf({ "src/saves/send.ts": source })).toEqual([
      ["src/saves/send.ts", "_send", "sync_apply", "procedure"],
    ]);
  });

  it("still reports every other call inside a declared sender", () => {
    const source = `${SENDER_TYPE}
      const _send: WebSaveSender<Client> = async ({ dbClient, request }) => {
        await dbClient.rpc("rpc_notes__save", { request });
        await dbClient.rpc(request.isOld ? "rpc_notes__old" : "sync_apply");
        await dbClient.from("notes").insert(request);
        await fetch("https://example.invalid/notes");
      };`;

    expect(_inventoryOf({ "src/saves/send.ts": source }).sort()).toEqual([
      ["src/saves/send.ts", "_send", "https://example.invalid/notes", "live"],
      ["src/saves/send.ts", "_send", "notes", "mutation"],
      ["src/saves/send.ts", "_send", "rpc_notes__old", "procedure"],
      ["src/saves/send.ts", "_send", "rpc_notes__save", "procedure"],
      ["src/saves/send.ts", "_send", "sync_apply", "procedure"],
    ]);
  });

  it.each([
    `let name = "sync_apply";
      if (request.isOld) { name = "rpc_notes__save"; }`,
    `const name = "sync_apply" as "sync_apply" | (string & {});`,
  ])("still reports a save whose name is not a literal: %s", (statement) => {
    const source = `${SENDER_TYPE}
      const _send: WebSaveSender<Client> = async ({ dbClient, request }) => {
        ${statement}
        return dbClient.rpc(name, { p_request: request });
      };`;
    const sites = inventory(
      CoverageFixtures.create({ "src/saves/send.ts": source }),
    );

    expect(sites).toEqual([
      expect.objectContaining({ symbol: "_send", kind: "procedure" }),
    ]);
  });
});
