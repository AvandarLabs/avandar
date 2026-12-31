import { z } from "zod";

/** The bound when it is a real ISO date, such as "2020-02-29". */
export function toDateBound(bound: string | undefined): string | undefined {
  return z.iso.date().safeParse(bound).data;
}
