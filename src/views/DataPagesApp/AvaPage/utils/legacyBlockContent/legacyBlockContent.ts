import type { TableBlockProps } from "@/views/DataPagesApp/AvaPage/AvaPage.types";

/** Resolves an embeddable URL from data page configuration. */
export function getEmbedUrlFromValue(url: string): string | undefined {
  const trimmedURL: string = url.trim();

  return trimmedURL.length > 0 ? trimmedURL : undefined;
}

/** Resolves an iframe height from data page configuration. */
export function getIframeHeightFromValue(height: number): number {
  if (!Number.isFinite(height)) {
    return 420;
  }

  if (height < 200) {
    return 200;
  }

  if (height > 1200) {
    return 1200;
  }

  return height;
}

/** Parses delimited data page table text into display rows. */
export function getTableRowsFromText(options: {
  data: string;
  delimiter: TableBlockProps["delimiter"];
}): string[][] {
  const delimiterValue: string =
    options.delimiter === "tab"
      ? "\t"
      : options.delimiter === "pipe"
        ? "|"
        : ",";

  return options.data
    .split("\n")
    .map((line) => {
      return line.trim();
    })
    .filter((line) => {
      return line.length > 0;
    })
    .map((line) => {
      return line
        .split(delimiterValue)
        .map((cell) => {
          return cell.trim();
        })
        .filter((cell) => {
          return cell.length > 0;
        });
    })
    .filter((row) => {
      return row.length > 0;
    });
}
