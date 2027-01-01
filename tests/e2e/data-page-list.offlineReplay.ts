/** Installs browser-side replay of the page reads captured while online. */
export async function replayCapturedReads({
  account,
  entries,
}: Readonly<{
  account: string;
  entries: ReadonlyArray<[string, string]>;
}>): Promise<void> {
  const cache = await caches.open("supabase-drafts");
  await Promise.all(
    entries.map(([url, body]) => {
      const key = new URL(url);
      const select = key.searchParams.get("select");
      if (
        key.pathname !== "/rest/v1/data_pages__drafts" ||
        (select !== "data_page_id" && !select?.split(",").includes("document"))
      ) {
        return Promise.resolve();
      }
      key.searchParams.set("__avandar_draft_account", account);
      return cache.put(
        key.href,
        new Response(body, {
          headers: { "Content-Type": "application/json" },
        }),
      );
    }),
  );
  const replay = new Map(entries);
  const onlineFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const request = input instanceof Request ? input : undefined;
    const url = new URL(request?.url ?? String(input), location.href);
    const body = replay.get(url.href);
    if (
      !navigator.onLine &&
      (init?.method ?? request?.method ?? "GET").toUpperCase() === "GET" &&
      body !== undefined
    ) {
      return new Response(body, {
        headers: { "Content-Type": "application/json" },
      });
    }
    return onlineFetch(input, init);
  };
}
