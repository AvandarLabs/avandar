import { DataPageHeldVersionLine } from "./DataPageHeldVersionLine";
import css from "./PageNotice.module.css";
import type { HeldVersions } from "@/views/DataPageView/storage/HeldVersions/useHeldVersions";
import type { ReactNode } from "react";

type Props = {
  heldVersions: HeldVersions;
  copyingId: string | undefined;
  onKeep: (id: string) => Promise<void>;
  onDrop: (id: string) => void;
};

/** Displays off-screen held versions newest first below the conflict band. */
export function DataPageHeldVersionList(props: Readonly<Props>): ReactNode {
  const { heldVersions, copyingId, onKeep, onDrop } = props;
  const offScreen = heldVersions.versions
    .filter((version) => {
      return !version.isOnScreen;
    })
    .toReversed();
  return (
    <div className={css.lines}>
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
