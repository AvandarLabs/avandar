import {
  IconAlertCircle,
  IconAlertTriangle,
  IconInfoCircle,
} from "@tabler/icons-react";
import type { ReactNode } from "react";

/** How much a problem matters: it blocks the save, changes data, or informs. */
export type ProblemWeight = "blocks" | "changes" | "informs";

type Props = {
  weight: ProblemWeight;
};

/** Severity icon for one problem in CombineProblems. */
export function CombineProblemIcon({ weight }: Readonly<Props>): ReactNode {
  if (weight === "blocks") {
    return (
      <IconAlertCircle
        size={16}
        color="var(--mantine-color-danger-7)"
        aria-hidden
      />
    );
  }
  if (weight === "changes") {
    return (
      <IconAlertTriangle
        size={16}
        color="var(--mantine-color-warning-7)"
        aria-hidden
      />
    );
  }
  return (
    <IconInfoCircle size={16} color="var(--mantine-color-dimmed)" aria-hidden />
  );
}
