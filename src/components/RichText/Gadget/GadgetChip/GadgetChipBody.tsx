import { useLingui } from "@lingui/react/macro";
import { VisuallyHidden } from "@mantine/core";
import { IconLock } from "@tabler/icons-react";
import classes from "@/components/RichText/Gadget/GadgetChip/GadgetChip.module.css";
import type {
  GadgetDefinition,
  GadgetSummary,
} from "@/components/RichText/Gadget/gadgetRegistry/gadgetRegistry";
import type { ReactNode } from "react";

type Props = {
  definition: GadgetDefinition;
  summary: GadgetSummary;
};

/** Icon and label/skeleton contents inside a GadgetChip. */
export function GadgetChipBody({ definition, summary }: Props): ReactNode {
  const { i18n } = useLingui();
  const { Icon } = definition;
  if (summary.status === "available") {
    return (
      <>
        <Icon size={13} aria-hidden className={classes.icon} />
        <span className={classes.label}>{summary.name}</span>
      </>
    );
  }
  if (summary.status === "unavailable") {
    return (
      <>
        <IconLock size={13} aria-hidden className={classes.icon} />
        <span className={classes.label}>
          {i18n._(definition.unavailableLabel)}
        </span>
      </>
    );
  }
  return (
    <>
      <Icon size={13} aria-hidden className={classes.icon} />
      <span className={classes.skeleton} aria-hidden />
      <VisuallyHidden>{i18n._(definition.loadingLabel)}</VisuallyHidden>
    </>
  );
}
