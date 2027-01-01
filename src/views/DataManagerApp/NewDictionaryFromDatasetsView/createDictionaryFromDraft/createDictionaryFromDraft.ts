import { Model } from "@avandar/models";
import { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import { DataDictionaryClient } from "@/clients/dataDictionaries/DataDictionaryClient/DataDictionaryClient";
import { Logger } from "@/utils/Logger";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";

/**
 * Thrown when saving a new dictionary's contents failed and the empty
 * dictionary could not be removed again. `useCreateDictionary` reads
 * `dictionaryName` to tell the user which dictionary to delete themselves.
 */
export class DictionaryLeftBehindError extends Error {
  readonly dictionaryName: string;

  constructor(dictionaryName: string, options: { cause: unknown }) {
    super(`The empty dictionary ${dictionaryName} was left behind`, options);
    this.name = "DictionaryLeftBehindError";
    this.dictionaryName = dictionaryName;
  }
}

/**
 * Removes a dictionary, then reads it back to confirm that it is gone. Resolves
 * true only when it is. A refused delete or a failed read is logged and
 * resolves false, so the caller can report the error that came first.
 */
async function _deleteAndConfirm(
  dictionary: DataDictionary.T,
): Promise<boolean> {
  try {
    await DataDictionaryClient.delete({ from: dictionary });
    const remaining = await DataDictionaryClient.getById({ id: dictionary.id });
    return remaining === undefined;
  } catch (error) {
    Logger.error(error, { devMsg: "Removing the empty dictionary failed" });
    return false;
  }
}

type CreateDictionaryFromDraftOptions = {
  workspaceId: Workspace.Id;
  owner: Readonly<Pick<UserProfile.T, "userId" | "profileId">>;
  name: string;
  description: string;
  datasetIds: readonly Dataset.Id[];
  draft: DataDictionary.Draft;
};

/**
 * Creates a dictionary learned from datasets: the dictionary row, with the
 * datasets it was learned from, then its entries and code lists through the
 * save RPC. These are two writes, so when the second fails the new, empty
 * dictionary is removed again and the error is thrown on, which leaves the
 * user's work in the create flow to retry. When the removal fails too, a
 * `DictionaryLeftBehindError` is thrown instead, naming the empty dictionary.
 */
export async function createDictionaryFromDraft(
  options: Readonly<CreateDictionaryFromDraftOptions>,
): Promise<DataDictionary.T> {
  const dictionary = await DataDictionaryClient.insert({
    data: Model.make("DataDictionary", {
      workspaceId: options.workspaceId,
      ownerId: options.owner.userId,
      ownerProfileId: options.owner.profileId,
      name: options.name,
      description: options.description || undefined,
      createdFromDatasetIds: [...options.datasetIds],
    }),
  });
  try {
    await DataDictionaryClient.saveContents(
      DataDictionary.buildSavePayload({
        dictionaryId: dictionary.id,
        draft: options.draft,
      }),
    );
  } catch (error) {
    const isRemoved = await _deleteAndConfirm(dictionary);
    if (!isRemoved) {
      throw new DictionaryLeftBehindError(dictionary.name, { cause: error });
    }
    throw error;
  }
  return dictionary;
}
