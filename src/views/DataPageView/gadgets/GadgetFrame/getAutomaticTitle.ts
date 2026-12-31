import { msg } from "@lingui/core/macro";
import { dataQuestionLabel } from "@/views/DataPageView/gadgets/copy/dataQuestionLabel/dataQuestionLabel";
import type { useLingui } from "@lingui/react/macro";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { NumberGadgetSettings } from "$/models/DataPage/gadgets/NumberGadgetDescriptor/NumberGadgetDescriptor";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { AnyGadgetView } from "@/views/DataPageView/gadgets/GadgetView.types";

/** A block's title while its author has given it no name. */
export function getAutomaticTitle({
  block,
  hasDescriptor,
  view,
  i18n,
}: Pick<GadgetFrameProps, "block"> &
  Pick<ReturnType<typeof useLingui>, "i18n"> & {
    hasDescriptor: boolean;
    view: AnyGadgetView | undefined;
  }): string {
  const numberSettings =
    block.kind === "number" && hasDescriptor
      ? (block.settings as NumberGadgetSettings)
      : undefined;
  const chartSettings =
    block.kind === "chart" && hasDescriptor
      ? (block.settings as ChartGadgetSettings)
      : undefined;
  const form = numberSettings?.query.form ?? chartSettings?.query.form;
  return form
    ? dataQuestionLabel(form)
    : view
      ? i18n._(view.label)
      : i18n._(msg`Block`);
}
