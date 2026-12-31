// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { I18nProvider } from "@lingui/react";
import {
  QueryClient,
  QueryClientProvider,
  onlineManager,
} from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useLayoutEffect } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { i18n } from "@/i18n/i18n";
import { DataPagePictureSourceContext } from "../../pictures/DataPagePictureSourceContext";
import { DataPageImage } from "./DataPageImage";

afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
  vi.restoreAllMocks();
});

it("shows the description when a file has no source", () => {
  render(
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={new QueryClient()}>
        <DataPageImage
          picture={{ fileId: "one" }}
          alt="A tree"
          width={400}
          height={200}
        />
      </QueryClientProvider>
    </I18nProvider>,
  );
  expect(screen.getByRole("img", { name: "A tree" })).toBeTruthy();
});

it("shows the description while a file query is paused offline", async () => {
  onlineManager.setOnline(false);
  const source = { id: "page", load: vi.fn() };
  render(
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={new QueryClient()}>
        <DataPagePictureSourceContext.Provider value={source}>
          <DataPageImage picture={{ fileId: "one" }} alt="A tree" />
        </DataPagePictureSourceContext.Provider>
      </QueryClientProvider>
    </I18nProvider>,
  );
  await waitFor(() => {
    return expect(screen.getByRole("img", { name: "A tree" })).toBeTruthy();
  });
});

it("loads one file for two pictures, excludes it from persistence, and revokes both addresses", async () => {
  const create = vi
    .spyOn(URL, "createObjectURL")
    .mockReturnValue("blob:picture");
  const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const source = {
    id: "page",
    load: vi.fn().mockResolvedValue(new Blob(["picture"])),
  };
  const client = new QueryClient();
  const view = render(
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <DataPagePictureSourceContext.Provider value={source}>
          <DataPageImage picture={{ fileId: "one" }} alt="First" />
          <DataPageImage picture={{ fileId: "one" }} alt="Second" />
        </DataPagePictureSourceContext.Provider>
      </QueryClientProvider>
    </I18nProvider>,
  );
  await waitFor(() => {
    return expect(screen.getByAltText("First").getAttribute("src")).toBe(
      "blob:picture",
    );
  });
  expect(source.load).toHaveBeenCalledOnce();
  expect(
    client
      .getQueryCache()
      .find({ queryKey: ["data-page-picture", "page", "one"] })?.meta,
  ).toEqual({ persist: false });
  view.unmount();
  expect(create).toHaveBeenCalledTimes(2);
  expect(revoke).toHaveBeenCalledTimes(2);
});

it("recovers when a failed web picture is replaced", () => {
  const client = new QueryClient();
  const view = render(
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <DataPageImage
          picture={{ url: "https://example.org/one" }}
          alt="Tree"
        />
      </QueryClientProvider>
    </I18nProvider>,
  );
  fireEvent.error(screen.getByAltText("Tree"));
  expect(screen.getByRole("img", { name: "Tree" }).tagName).toBe("DIV");
  view.rerender(
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <DataPageImage
          picture={{ url: "https://example.org/two" }}
          alt="Tree"
        />
      </QueryClientProvider>
    </I18nProvider>,
  );
  expect(screen.getByAltText("Tree").getAttribute("src")).toBe(
    "https://example.org/two",
  );
});

it("does not render the previous blob address when the file changes", async () => {
  const first = new Blob(["first"]);
  const second = new Blob(["second"]);
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
    return blob === first ? "blob:first" : "blob:second";
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const client = new QueryClient();
  client.setQueryData(["data-page-picture", "page", "one"], first);
  client.setQueryData(["data-page-picture", "page", "two"], second);
  const source = { id: "page", load: vi.fn() };
  const observed: Array<string | null> = [];
  function Observe({ fileId }: { fileId: string }) {
    useLayoutEffect(() => {
      observed.push(
        document.querySelector('img[alt="Tree"]')?.getAttribute("src") ?? null,
      );
    }, [fileId]);
    return (
      <DataPagePictureSourceContext.Provider value={source}>
        <DataPageImage picture={{ fileId }} alt="Tree" />
      </DataPagePictureSourceContext.Provider>
    );
  }
  const view = render(
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <Observe fileId="one" />
      </QueryClientProvider>
    </I18nProvider>,
  );
  await waitFor(() => {
    return expect(screen.getByAltText("Tree").getAttribute("src")).toBe(
      "blob:first",
    );
  });
  observed.length = 0;
  view.rerender(
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <Observe fileId="two" />
      </QueryClientProvider>
    </I18nProvider>,
  );
  await waitFor(() => {
    return expect(screen.getByAltText("Tree").getAttribute("src")).toBe(
      "blob:second",
    );
  });
  expect(observed).not.toContain("blob:first");
});

it("retries an address after another picture has replaced it", () => {
  const client = new QueryClient();
  const picture = (url: string) => {
    return (
      <I18nProvider i18n={i18n}>
        <QueryClientProvider client={client}>
          <DataPageImage picture={{ url }} alt="Tree" />
        </QueryClientProvider>
      </I18nProvider>
    );
  };
  const view = render(picture("https://example.org/one"));
  fireEvent.error(screen.getByAltText("Tree"));
  view.rerender(picture("https://example.org/two"));
  view.rerender(picture("https://example.org/one"));
  expect(screen.getByAltText("Tree").getAttribute("src")).toBe(
    "https://example.org/one",
  );
});

it("reserves the specified ratio while loading", () => {
  const source = {
    id: "page",
    load: vi.fn(() => {
      return new Promise<Blob>(() => {});
    }),
  };
  render(
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={new QueryClient()}>
        <DataPagePictureSourceContext.Provider value={source}>
          <DataPageImage
            picture={{ fileId: "one" }}
            alt="Tree"
            width={400}
            height={200}
          />
        </DataPagePictureSourceContext.Provider>
      </QueryClientProvider>
    </I18nProvider>,
  );
  const placeholder = document.querySelector<HTMLElement>(
    "[data-page-picture-placeholder]",
  );
  expect(placeholder?.getAttribute("aria-busy")).toBe("true");
  expect(placeholder?.style.getPropertyValue("--picture-ratio")).toBe(
    "400 / 200",
  );
});

it.each(["", "   "])(
  "uses the fallback for a missing picture with blank description %j",
  (alt) => {
    render(
      <I18nProvider i18n={i18n}>
        <QueryClientProvider client={new QueryClient()}>
          <DataPageImage picture={{ fileId: "missing" }} alt={alt} />
        </QueryClientProvider>
      </I18nProvider>,
    );
    expect(
      screen.getByRole("img", { name: "Picture without a description" }),
    ).toBeTruthy();
  },
);

it("shows a description during a cold offlineFirst download and recovers after reconnecting", async () => {
  let isOnline = false;
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => {
    return isOnline;
  });
  onlineManager.setOnline(false);
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:reconnected");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  let resolveLoad: (blob: Blob) => void = () => {};
  const source = {
    id: "page",
    load: vi.fn(() => {
      return new Promise<Blob>((resolve) => {
        resolveLoad = resolve;
      });
    }),
  };
  const client = new QueryClient({
    defaultOptions: { queries: { networkMode: "offlineFirst" } },
  });
  render(
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <DataPagePictureSourceContext.Provider value={source}>
          <DataPageImage picture={{ fileId: "one" }} alt="A tree" />
        </DataPagePictureSourceContext.Provider>
      </QueryClientProvider>
    </I18nProvider>,
  );
  expect(source.load).toHaveBeenCalledOnce();
  expect(
    screen.getByRole("img", { name: "A tree" }).getAttribute("aria-busy"),
  ).toBe("false");
  await act(async () => {
    isOnline = true;
    onlineManager.setOnline(true);
    window.dispatchEvent(new Event("online"));
    resolveLoad(new Blob(["picture"]));
  });
  await waitFor(() => {
    return expect(screen.getByAltText("A tree").getAttribute("src")).toBe(
      "blob:reconnected",
    );
  });
});

it("keeps a cached picture visible while offline", async () => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  onlineManager.setOnline(false);
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:cached");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const client = new QueryClient({
    defaultOptions: { queries: { networkMode: "offlineFirst" } },
  });
  client.setQueryData(
    ["data-page-picture", "page", "one"],
    new Blob(["cached"]),
  );
  const source = { id: "page", load: vi.fn() };
  render(
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <DataPagePictureSourceContext.Provider value={source}>
          <DataPageImage picture={{ fileId: "one" }} alt="A tree" />
        </DataPagePictureSourceContext.Provider>
      </QueryClientProvider>
    </I18nProvider>,
  );
  await waitFor(() => {
    return expect(screen.getByAltText("A tree").getAttribute("src")).toBe(
      "blob:cached",
    );
  });
  expect(source.load).not.toHaveBeenCalled();
});

it("keeps ordinary pictures at intrinsic width and scales their height responsively", () => {
  const css = readFileSync(
    "src/views/DataPageView/blocks/DataPageImage/DataPageImage.module.css",
    "utf8",
  );
  const [, pictureRule] =
    css.match(/\.dataPageImagePicture\s*\{([^}]*)\}/) ?? [];
  expect(pictureRule).toMatch(/^\s*inline-size:\s*auto;/m);
  expect(pictureRule).toMatch(/^\s*max-inline-size:\s*100%;/m);
  expect(pictureRule).toMatch(/^\s*block-size:\s*auto;/m);
  expect(
    readFileSync(
      "src/views/DataPageView/blocks/PageCoverPicture/PageCoverPicture.module.css",
      "utf8",
    ),
  ).toMatch(/\.pageCoverPictureImage\s*\{[^}]*block-size:\s*260px/);
  expect(
    readFileSync(
      "src/views/DataPageView/blocks/PageLogoPicture/PageLogoPicture.module.css",
      "utf8",
    ),
  ).toMatch(/\.pageLogoPictureImage\s*\{[^}]*block-size:\s*44px/);
});

it("shows the accessible description after a source rejects", async () => {
  const source = {
    id: "page",
    load: vi.fn().mockRejectedValue(new Error("download failed")),
  };
  const client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 } },
  });
  render(
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <DataPagePictureSourceContext.Provider value={source}>
          <DataPageImage picture={{ fileId: "one" }} alt="A tree" />
        </DataPagePictureSourceContext.Provider>
      </QueryClientProvider>
    </I18nProvider>,
  );
  const fallback = await screen.findByRole("img", { name: "A tree" });
  expect(fallback.textContent).toBe("A tree");
  expect(fallback.getAttribute("aria-busy")).toBe("false");
  expect(source.load).toHaveBeenCalledTimes(2);
});
