import { z } from "zod";

/**
 * Gets the text when it is a real ISO date, such as "2020-02-29". It exists so
 * that a stored bound that is not a date is treated as no bound, for example
 * when reading where a date range filter starts.
 */
export function getIsoDateFromText(
  text: string | undefined,
): string | undefined {
  return z.iso.date().safeParse(text).data;
}
