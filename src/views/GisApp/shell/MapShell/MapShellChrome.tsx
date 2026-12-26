import css from "@/views/GisApp/shell/MapShell/MapShell.module.css";
import { SkipLinks } from "@/views/GisApp/shell/SkipLinks/SkipLinks";
import type { ReactNode, RefCallback } from "react";

type Props = {
  topBar: ReactNode;
  layerPanel: ReactNode;
  inspector?: ReactNode;
  legend: ReactNode;
  toolCluster: ReactNode;
  statusCard: ReactNode;
  timeSlider?: ReactNode;
  firstRunCard: ReactNode;
  isChromeHidden: boolean;
  topBarRef: RefCallback<HTMLDivElement>;
  leftColumnRef: RefCallback<HTMLDivElement>;
  rightColumnRef: RefCallback<HTMLDivElement>;
  readOnlyHeading: string;
  readOnlyBody: string;
};

/** Renders floating map chrome over the canvas, or hides it when requested. */
export function MapShellChrome(props: Readonly<Props>): ReactNode {
  return (
    <div className={css.mapShellChrome}>
      <SkipLinks isChromeHidden={props.isChromeHidden} />
      <div className={css.mapShellReadOnlyNotice} role="status">
        <span>
          <strong>{props.readOnlyHeading}</strong> {props.readOnlyBody}
        </span>
      </div>
      {props.isChromeHidden ? null : (
        <>
          <div className={css.mapShellTopBar} ref={props.topBarRef}>
            {props.topBar}
          </div>
          {props.firstRunCard ? (
            <div className={css.mapShellFirstRun}>{props.firstRunCard}</div>
          ) : null}
          <div className={css.mapShellLeftColumn} ref={props.leftColumnRef}>
            {props.layerPanel}
          </div>
          {props.inspector ? (
            <div className={css.mapShellRightColumn} ref={props.rightColumnRef}>
              {props.inspector}
            </div>
          ) : null}
          <div className={css.mapShellBottomLeft}>{props.legend}</div>
          <div className={css.mapShellBottomCenter}>
            {props.statusCard}
            {props.timeSlider}
            {props.toolCluster}
          </div>
        </>
      )}
    </div>
  );
}
