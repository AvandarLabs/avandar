import type { Page } from "@playwright/test";

/** Compares screenshots in a browser canvas for visual parity tests. */
export async function getDifferentPixelShare(
  options: Readonly<{ blankPage: Page; first: Buffer; second: Buffer }>,
): Promise<number> {
  const { blankPage, first, second } = options;
  return await blankPage.evaluate(
    async (pictures) => {
      const [a, b] = await Promise.all(
        pictures.map(async (base64) => {
          const bytes = Uint8Array.from(atob(base64), (character) => {
            return character.charCodeAt(0);
          });
          const bitmap = await createImageBitmap(
            new Blob([bytes], { type: "image/png" }),
          );
          const canvas = document.createElement("canvas");
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          const context = canvas.getContext("2d")!;
          context.drawImage(bitmap, 0, 0);
          return context.getImageData(0, 0, bitmap.width, bitmap.height);
        }),
      );
      if (a!.width !== b!.width || a!.height !== b!.height) {
        return 1;
      }
      const differentPixels = a!.data.reduce((count, _, index) => {
        if (index % 4 !== 0) {
          return count;
        }
        const isDifferent = [0, 1, 2].some((channel) => {
          return (
            Math.abs(a!.data[index + channel]! - b!.data[index + channel]!) > 24
          );
        });
        return count + (isDifferent ? 1 : 0);
      }, 0);
      return differentPixels / (a!.data.length / 4);
    },
    [first.toString("base64"), second.toString("base64")],
  );
}
