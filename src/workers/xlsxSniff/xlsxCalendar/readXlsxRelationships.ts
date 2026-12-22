import { XlsxXml } from "./XlsxXml";
import type { SaxesTagNS } from "saxes";

const MAX_METADATA_ENTRIES = 100_000;

/** One OOXML package relationship. */
export type XlsxRelationship = {
  id: string;
  type: string;
  target: string;
  base: string;
  external: boolean;
};

function _relationshipFromTag({
  tag,
  base,
  seen,
}: {
  tag: SaxesTagNS;
  base: string;
  seen: Set<string>;
}): XlsxRelationship {
  const id = XlsxXml.getXlsxAttributeFromTag({ tag: tag, name: "Id" });
  const type = XlsxXml.getXlsxAttributeFromTag({
    tag: tag,
    name: "Type",
  });
  const target = XlsxXml.getXlsxAttributeFromTag({
    tag: tag,
    name: "Target",
  });
  if (
    !id ||
    !type ||
    !target ||
    seen.has(id) ||
    seen.size >= MAX_METADATA_ENTRIES
  ) {
    throw new Error("Invalid workbook relationship");
  }
  seen.add(id);
  return {
    id,
    type,
    target,
    base,
    external:
      XlsxXml.getXlsxAttributeFromTag({
        tag: tag,
        name: "TargetMode",
      })?.toLowerCase() === "external",
  };
}

type OpenRelationshipOptions = {
  tag: SaxesTagNS;
  parents: string[];
  relationships: XlsxRelationship[];
  seen: Set<string>;
  base: string;
};

function _openRelationship({
  tag,
  parents,
  relationships,
  seen,
  base,
}: OpenRelationshipOptions): void {
  if (parents.join("/") !== "Relationships/Relationship") {
    return;
  }
  relationships.push(_relationshipFromTag({ tag, base, seen }));
}

/**
 * Reads the relationships declared by one OOXML package part.
 *
 * Called only by `readXlsxWorksheet`.
 */
export function readXlsxRelationships({
  bytes,
  path,
  base,
}: {
  bytes: Uint8Array;
  path: string;
  base: string;
}): XlsxRelationship[] {
  const relationships: XlsxRelationship[] = [];
  const seen = new Set<string>();
  XlsxXml.parseXlsxXml({
    bytes: XlsxXml.readXlsxPart({ bytes: bytes, path: path }),
    visitor: {
      open: (tag, parents) => {
        _openRelationship({ tag, parents, relationships, seen, base });
      },
    },
    namespace: "relationships",
  });
  return relationships;
}
