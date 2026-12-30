import http from "node:http";
import https from "node:https";
import { PassThrough } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createReleasableApiServer } from "./createReleasableApiServer";

const servers: http.Server[] = [];
async function _listen(server: http.Server): Promise<number> {
  servers.push(server);
  await new Promise<void>((resolve) => {
    return server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("missing address");
  }
  return address.port;
}
afterEach(async () => {
  await Promise.all(
    servers.splice(0).map((server) => {
      return new Promise<void>((resolve) => {
        server.close(() => {
          return resolve();
        });
        server.closeAllConnections();
      });
    }),
  );
});
describe("releasable API proxy", () => {
  it("rejects invalid upstreams before connecting", () => {
    [
      "https://example.invalid",
      "http://192.0.2.1:54321",
      "ftp://127.0.0.1:54321",
      "not-a-url",
    ].forEach((upstreamUrl) => {
      expect(() => {
        return createReleasableApiServer({
          upstreamUrl,
          getMainTable: () => {
            return "present";
          },
        });
      }).toThrow();
    });
  });
  it("forwards to the configured loopback and rejects cross-origin absolute targets", async () => {
    const paths: string[] = [];
    const upstreamPort = await _listen(
      http.createServer((request, response) => {
        paths.push(request.url ?? "");
        response.end('{"max_shareable_dashboards_allowed":1}');
      }),
    );
    let mainTable: "present" | "missing" = "present";
    const proxy = createReleasableApiServer({
      upstreamUrl: `http://127.0.0.1:${upstreamPort}`,
      getMainTable: () => {
        return mainTable;
      },
    });
    const proxyPort = await _listen(proxy.server);
    await fetch(`http://127.0.0.1:${proxyPort}/auth/v1/token`);
    await fetch(`http://127.0.0.1:${proxyPort}/rest/v1/workspaces`);
    expect(paths).toEqual(["/auth/v1/token", "/rest/v1/workspaces"]);
    const status = await new Promise<number | undefined>((resolve, reject) => {
      http
        .get(
          {
            host: "127.0.0.1",
            port: proxyPort,
            path: "http://example.invalid/rest/v1/workspaces",
          },
          (response) => {
            response.resume();
            resolve(response.statusCode);
          },
        )
        .on("error", reject);
    });
    expect(status).toBe(400);
    expect(paths).toHaveLength(2);
    mainTable = "missing";
    const missing = await fetch(
      `http://127.0.0.1:${proxyPort}/rest/v1/dashboards`,
    );
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({
      code: "PGRST205",
      details: null,
      hint: null,
      message:
        "Could not find the table 'public.dashboards' in the schema cache",
    });
    expect(
      await (
        await fetch(`http://127.0.0.1:${proxyPort}/rest/v1/workspaces`)
      ).text(),
    ).toContain("max_shareable_renamed");
    await proxy.close();
    servers.splice(servers.indexOf(proxy.server), 1);
  });
  it("accepts each loopback host for HTTP and HTTPS", async () => {
    const proxies = ["127.0.0.1", "localhost", "[::1]"].flatMap((host) => {
      return ["http:", "https:"].map((protocol) => {
        return createReleasableApiServer({
          upstreamUrl: `${protocol}//${host}:12345`,
          getMainTable: () => {
            return "present";
          },
        });
      });
    });
    expect(proxies).toHaveLength(6);
    await Promise.all(
      proxies.map((proxy) => {
        return proxy.close();
      }),
    );
  });
  it("selects HTTPS transport and an HTTPS agent for a loopback upstream", async () => {
    const request = vi.spyOn(https, "request").mockImplementation(() => {
      const stream = new PassThrough();
      queueMicrotask(() => {
        return stream.emit("error", new Error("fixture transport"));
      });
      return stream as never;
    });
    try {
      const proxy = createReleasableApiServer({
        upstreamUrl: "https://127.0.0.1:12345",
        getMainTable: () => {
          return "present";
        },
      });
      const port = await _listen(proxy.server);
      await expect(
        fetch(`http://127.0.0.1:${port}/auth/v1/token`),
      ).rejects.toThrow();
      expect(request).toHaveBeenCalledTimes(1);
      const [target, options] = request.mock.calls[0]!;
      expect((target as URL).origin).toBe("https://127.0.0.1:12345");
      expect((options as http.RequestOptions).agent).toBeInstanceOf(
        https.Agent,
      );
      await proxy.close();
      servers.splice(servers.indexOf(proxy.server), 1);
    } finally {
      request.mockRestore();
    }
  });
});
