/** Holds back the answers to chosen queries, so a spec can look meanwhile. */
import type { Page } from "@playwright/test";

type DataHold = { text: string; held: Array<() => void> };

type HoldingWindow = typeof window & { dataHold: DataHold };

/**
 * Lets a test hold back the answer for a county: a query that names it is not
 * handed to the database until the test says so.
 */
export async function installDataHold(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage;
    const hold: DataHold = { text: "", held: [] };
    (window as HoldingWindow).dataHold = hold;
    Worker.prototype.postMessage = function postOrHold(
      this: Worker,
      ...args: unknown[]
    ) {
      const send = () => {
        post.apply(this, args as Parameters<typeof post>);
      };
      const data = (args[0] as { data?: unknown } | undefined)?.data;
      const isHeld =
        !!hold.text &&
        Array.isArray(data) &&
        data.some((item) => {
          return typeof item === "string" && item.includes(hold.text);
        });
      if (isHeld) {
        hold.held.push(send);
        return;
      }
      send();
    } as typeof post;
  });
}

/** Holds back the answer to every query from now on that names `text`. */
export async function holdData({
  page,
  text,
}: {
  page: Page;
  text: string;
}): Promise<void> {
  await page.evaluate((heldText) => {
    (window as HoldingWindow).dataHold.text = heldText;
  }, text);
}

/** How many queries are being held back. */
export async function countHeldData(page: Page): Promise<number> {
  return page.evaluate(() => {
    return (window as HoldingWindow).dataHold.held.length;
  });
}

/** Lets the held queries go, and holds no more. */
export async function releaseData(page: Page): Promise<void> {
  await page.evaluate(() => {
    const hold = (window as HoldingWindow).dataHold;
    hold.text = "";
    hold.held.splice(0).forEach((send) => {
      send();
    });
  });
}
