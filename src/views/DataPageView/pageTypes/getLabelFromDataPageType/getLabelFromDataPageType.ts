import { msg } from "@lingui/core/macro";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { MessageDescriptor } from "@lingui/core";

const LABELS: Record<DataPageType, MessageDescriptor> = {
  blank: msg`Blank`,
  dashboard: msg`Dashboard`,
  article: msg`Article or blog post`,
  wrapup: msg`Year-end wrap-up`,
  donor_report: msg`Donor report`,
};

/** Returns the message used to label a page type in the page chooser. */
export function getLabelFromDataPageType(
  pageType: DataPageType,
): MessageDescriptor {
  return LABELS[pageType];
}
