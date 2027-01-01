import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

export type HeaderPart = "cover" | "logo" | "subtitle" | "byline";

/** Whether a header part is present, including empty fields. */
export function isHeaderPartOn(header: DataPageDocument.Header, part: HeaderPart): boolean {
  return part === "byline" ? header.author !== undefined || header.date !== undefined : header[part] !== undefined;
}

/** Adds or removes a header part, optionally restoring its previous contents. */
export function setHeaderPart(header: DataPageDocument.Header, options: { part: HeaderPart; isOn: boolean; restored?: Partial<DataPageDocument.Header> }): DataPageDocument.Header {
  const { part, isOn, restored } = options;
  if (part === "byline") {
    const { author: _author, date: _date, ...rest } = header;
    if (!isOn) return rest;
    if (restored && (restored.author !== undefined || restored.date !== undefined)) {
      return { ...rest, ...(restored.author !== undefined ? { author: restored.author } : {}), ...(restored.date !== undefined ? { date: restored.date } : {}) };
    }
    return { ...rest, author: "", date: "" };
  }
  const { [part]: _previous, ...rest } = header;
  if (!isOn) return rest;
  if (part === "subtitle") return { ...rest, subtitle: restored?.subtitle ?? "" };
  return { ...rest, [part]: restored?.[part] ?? { picture: null, alt: "" } };
}
