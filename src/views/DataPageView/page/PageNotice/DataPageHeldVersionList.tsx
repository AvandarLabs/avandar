import { DataPageHeldVersionLine } from "./DataPageHeldVersionLine";
import css from "./DataPageHeldVersionList.module.css";
import type { HeldVersions } from "@/views/DataPageView/storage/HeldVersions/useHeldVersions";
import type { ReactNode } from "react";

type Props = {
  heldVersions: HeldVersions;
  copyingId: string | undefined;
  onKeep: (id: string) => Promise<void>;
  onDrop: (id: string) => void;
};

/** Displays off-screen held versions newest first below the conflict band. */
export function DataPageHeldVersionList({
  heldVersions,
  copyingId,
  onKeep,
  onDrop,
}: Readonly<Props>): ReactNode {
  const offScreen = heldVersions.versions
    .filter((version) => {
      return !version.isOnScreen;
    })
    .toReversed();
  return (
    <div className={css.heldVersionList}>
      {offScreen.map((version) => {
        return (
          <DataPageHeldVersionLine
            key={version.id}
            version={version}
            canCopy={heldVersions.canCopy}
            hasSeveralVersions={heldVersions.versions.length > 1}
            copyingId={copyingId}
            onKeep={onKeep}
            onDrop={onDrop}
          />
        );
      })}
    </div>
  );
}
