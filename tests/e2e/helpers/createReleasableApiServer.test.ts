import http from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { createReleasableApiServer } from "./createReleasableApiServer";

const servers: http.Server[] = [];
async function listen(server: http.Server): Promise<number> {
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (address === null || typeof address === "string") { throw new Error("missing address"); }
  return address.port;
}
afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve) => { server.close(() => resolve()); server.closeAllConnections(); })));
});
describe("releasable API proxy", () => {
  it("rejects invalid upstreams before connecting", () => {
    ["https://example.invalid", "http://192.0.2.1:54321", "ftp://127.0.0.1:54321", "not-a-url"].forEach((upstreamUrl) => {
      expect(() => createReleasableApiServer({ upstreamUrl, getMainTable: () => "present" })).toThrow();
    });
  });
  it("forwards to the configured loopback and rejects cross-origin absolute targets", async () => {
    const paths: string[] = [];
    const upstreamPort = await listen(http.createServer((req, res) => { paths.push(req.url ?? ""); res.end('{"max_shareable_dashboards_allowed":1}'); }));
    let mainTable: "present" | "missing" = "present";
    const proxy = createReleasableApiServer({ upstreamUrl: `http://127.0.0.1:${upstreamPort}`, getMainTable: () => mainTable });
    const proxyPort = await listen(proxy.server);
    await fetch(`http://127.0.0.1:${proxyPort}/auth/v1/token`);
    await fetch(`http://127.0.0.1:${proxyPort}/rest/v1/workspaces`);
    expect(paths).toEqual(["/auth/v1/token", "/rest/v1/workspaces"]);
    const status = await new Promise<number | undefined>((resolve, reject) => {
      http.get({ host: "127.0.0.1", port: proxyPort, path: "http://example.invalid/rest/v1/workspaces" }, (res) => { res.resume(); resolve(res.statusCode); }).on("error", reject);
    });
    expect(status).toBe(400);
    expect(paths).toHaveLength(2);
    mainTable = "missing";
    expect((await fetch(`http://127.0.0.1:${proxyPort}/rest/v1/dashboards`)).status).toBe(404);
    expect(await (await fetch(`http://127.0.0.1:${proxyPort}/rest/v1/workspaces`)).text()).toContain("max_shareable_renamed");
    await proxy.close();
    servers.splice(servers.indexOf(proxy.server), 1);
  });
});
