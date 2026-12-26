import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { IconLock } from "@tabler/icons-react";
import { clsx } from "clsx";
import classes from "@/components/RichText/Gadget/GadgetChip/GadgetChip.module.css";
import type { ReactNode } from "react";

/** The copy shown for a gadget node whose stored ref is malformed. */
const UNKNOWN_GADGET_LABEL = msg`Unavailable item`;

/**
 * A locked chip for a gadget node whose stored ref is malformed, so the
 * node stays visible and can be selected and deleted. Use it wherever a
 * gadget node is drawn and its ref cannot be read.
 */
export function UnknownGadgetChip(): ReactNode {
  const { i18n } = useLingui();
  return (
    <span className={clsx(classes.chip, classes.unavailable)}>
      <IconLock size={13} aria-hidden className={classes.icon} />
      <span className={classes.label}>{i18n._(UNKNOWN_GADGET_LABEL)}</span>
    </span>
  );
}
