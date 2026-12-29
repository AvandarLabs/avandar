import { unzipSync } from "fflate";
import { archiveMemberFromPath } from "$/fileUrl/readArchive/archiveMemberFromPath.ts";
import type { ArchiveMember } from "$/fileUrl/readArchive/archiveMemberFromPath.ts";

/** Lists the files in a zip. A zip stored inside it is left sealed. */
export function readZipMembers(bytes: Uint8Array): ArchiveMember[] {
  const entries = unzipSync(bytes);
  return Object.entries(entries).flatMap(([path, entryBytes]) => {
    const member = archiveMemberFromPath(path, entryBytes);
    return member ? [member] : [];
  });
}
