import type { UnknownObject } from "@avandar/utils";

/**
 * Returns the key of the row that an update or a delete names. Use it in a
 * client whose data store finds a row by its key and compares nothing else.
 *
 * @throws If the row has no key, because the write would name no row. Also if
 * it may be written only while it is unchanged, because such a data store
 * would write it anyway.
 */
export function getKeyOfSeenRow({
  from,
  primaryKey,
  onlyIfUnchanged,
}: Readonly<{
  from: UnknownObject;
  primaryKey: string;
  onlyIfUnchanged?: boolean;
}>): unknown {
  if (onlyIfUnchanged) {
    throw new Error(
      "This data store cannot check whether a record is unchanged.",
    );
  }
  const key = from[primaryKey];
  if (key === undefined || key === null) {
    throw new Error(
      `The record has no value in its key column ${primaryKey}.`,
    );
  }
  return key;
}
