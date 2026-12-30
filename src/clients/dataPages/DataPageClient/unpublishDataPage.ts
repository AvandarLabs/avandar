import { assertIsDefined } from "@avandar/utils";
import {
  createTransitionClaim,
  finishCleanupTransition,
  recoverTransition,
} from "@/clients/dataPages/DataPageClient/dataPageSnapshotHelpers/dataPageSnapshotTransitions";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageMutationContext } from "@/clients/dataPages/DataPageClient/DataPageClient.types";

/** Returns a data page to draft and empties every snapshot bucket. */
export async function unpublishDataPage(
  options: Readonly<{
    context: DataPageMutationContext;
    dataPageId: DataPage.Id;
  }>,
): Promise<DataPage.T> {
  const logger = options.context.clientLogger.appendName("unpublishDataPage");
  logger.log("Unpublishing dashboard", { dataPageId: options.dataPageId });
  const initialDataPage = await options.context.getDataPageById(
    options.dataPageId,
  );
  assertIsDefined(initialDataPage, { name: "data page" });
  if (initialDataPage.snapshotTransitionKind === "unpublish") {
    const resumedDataPage = await finishCleanupTransition({
      context: options.context,
      dataPage: initialDataPage,
    });
    assertIsDefined(resumedDataPage, { name: "data page" });
    return resumedDataPage;
  }
  const dataPageForClaim =
    initialDataPage.snapshotTransitionKind === undefined
      ? initialDataPage
      : await recoverTransition({
          context: options.context,
          dataPage: initialDataPage,
          logger,
        });
  assertIsDefined(dataPageForClaim, { name: "data page" });
  const claimedDataPage = await createTransitionClaim({
    context: options.context,
    dataPage: dataPageForClaim,
    kind: "unpublish",
  });
  const updatedDataPage = await finishCleanupTransition({
    context: options.context,
    dataPage: claimedDataPage,
  });
  assertIsDefined(updatedDataPage, { name: "data page" });
  return updatedDataPage;
}

/** Deletes a data page row after emptying every snapshot bucket it owns. */
export async function fullDeleteDataPage(
  options: Readonly<{
    context: DataPageMutationContext;
    dataPageId: DataPage.Id;
  }>,
): Promise<void> {
  const logger = options.context.clientLogger.appendName("fullDelete");
  logger.log("Deleting dashboard", { id: options.dataPageId });
  const initialDataPage = await options.context.getDataPageById(
    options.dataPageId,
  );
  assertIsDefined(initialDataPage, { name: "data page" });
  if (initialDataPage.snapshotTransitionKind === "delete") {
    await finishCleanupTransition({
      context: options.context,
      dataPage: initialDataPage,
    });
    return;
  }
  const dataPageForClaim =
    initialDataPage.snapshotTransitionKind === undefined
      ? initialDataPage
      : await recoverTransition({
          context: options.context,
          dataPage: initialDataPage,
          logger,
        });
  if (dataPageForClaim === undefined) {
    return;
  }
  const claimedDataPage = await createTransitionClaim({
    context: options.context,
    dataPage: dataPageForClaim,
    kind: "delete",
  });
  await finishCleanupTransition({
    context: options.context,
    dataPage: claimedDataPage,
  });
}
