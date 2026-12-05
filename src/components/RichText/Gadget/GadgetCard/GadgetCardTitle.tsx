import { useLingui } from "@lingui/react/macro";
import { Skeleton, VisuallyHidden } from "@mantine/core";
import classes from "@/components/RichText/Gadget/GadgetCard/GadgetCard.module.css";
import type {
  GadgetDefinition,
  GadgetSummary,
} from "@/components/RichText/Gadget/gadgetRegistry/gadgetRegistry";
import type { ReactNode } from "react";

type Props = {
  definition: Pick<
    GadgetDefinition,
    "Icon" | "label" | "loadingLabel" | "unavailableLabel"
  >;
  summary: GadgetSummary;
  titleId: string;
};

/** Renders the title and type label in a GadgetCard header. */
export function GadgetCardTitle({
  definition,
  summary,
  titleId,
}: Props): ReactNode {
  const { i18n } = useLingui();
  if (summary.status === "unavailable") {
    return (
      <span id={titleId} className={classes.unavailableName}>
        {i18n._(definition.unavailableLabel)}
      </span>
    );
  }
  return (
    <>
      {summary.status === "available" ? (
        <span id={titleId} className={classes.name}>
          {summary.name}
        </span>
      ) : (
        <>
          <VisuallyHidden id={titleId}>
            {i18n._(definition.loadingLabel)}
          </VisuallyHidden>
          <Skeleton h={14} w={160} className={classes.nameSkeleton} />
        </>
      )}
      <span className={classes.kind}>{i18n._(definition.label)}</span>
    </>
  );
}
