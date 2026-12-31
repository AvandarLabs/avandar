/** Whether Electrobun hosts this page, including before its marker arrives. */
export function isElectrobunPage(): boolean {
  const { window: pageWindow } = globalThis as {
    window?: { __electrobunWebviewId?: number };
  };
  return pageWindow?.__electrobunWebviewId !== undefined;
}
