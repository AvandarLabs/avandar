/** The data page id in a data page editor URL, if the URL is one. */
export function parseDataPageIdFromEditorUrl(url: string): string | undefined {
  return url.match(/dashboards\/edit\/([0-9a-f-]{36})/i)?.[1];
}
