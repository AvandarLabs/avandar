import { XlsxXml } from "./XlsxXml";

type SharedStringState = {
  strings: string[];
  value: string;
  runText: string;
  estimatedBytes: number;
};

function _isSharedStringText(path: string[]): boolean {
  return ["sst/si/t", "sst/si/r/t"].includes(path.join("/"));
}

function _closeSharedString({
  path,
  state,
}: {
  path: string[];
  state: SharedStringState;
}): void {
  if (_isSharedStringText(path)) {
    state.value += XlsxXml.makeDecodedExcelTextFromEscapedText(state.runText);
  }
  if (path.join("/") !== "sst/si") {
    return;
  }
  state.estimatedBytes += 32 + state.value.length * 2;
  if (state.estimatedBytes > 128 * 1024 * 1024) {
    throw new Error("Workbook shared strings memory budget exceeded");
  }
  state.strings.push(state.value);
}

/**
 * Reads the workbook shared-string table, or an empty list when absent.
 *
 * Called only by `readXlsxWorksheet`.
 */
export function readXlsxSharedStrings({
  bytes,
  path,
}: {
  bytes: Uint8Array;
  path: string | undefined;
}): string[] {
  const state: SharedStringState = {
    strings: [],
    value: "",
    runText: "",
    estimatedBytes: 0,
  };
  if (!path) {
    return state.strings;
  }
  XlsxXml.parseXlsxXml({
    bytes: XlsxXml.readXlsxPart({ bytes: bytes, path: path }),
    visitor: {
      open: (_, parents) => {
        if (parents.join("/") === "sst/si") {
          state.value = "";
        } else if (_isSharedStringText(parents)) {
          state.runText = "";
        }
      },
      text: (text, parents) => {
        if (_isSharedStringText(parents)) {
          state.runText += text;
          if (state.value.length + state.runText.length > 131072) {
            throw new Error("Workbook string too large");
          }
        }
      },
      close: (parents) => {
        _closeSharedString({ path: parents, state });
      },
    },
  });
  return state.strings;
}
