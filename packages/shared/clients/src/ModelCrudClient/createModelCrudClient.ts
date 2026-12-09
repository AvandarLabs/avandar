import { withLogger } from "@avandar/logger";
import {
  createModelCrudReadMethods,
  createModelCrudWriteMethods,
} from "@clients/ModelCrudClient/createModelCrudMethods.ts";
import { createServiceClient } from "@clients/ServiceClient/createServiceClient.ts";
import type { ILogger } from "@avandar/logger";
import type { ModelCrudParserRegistry } from "@clients/makeParserRegistry/makeParserRegistry.ts";
import type {
  ClientReturningOnlyPromises,
  CrudModelSpec,
  ModelCrudClient,
  ModelCrudFunctions,
} from "@clients/ModelCrudClient/ModelCrudClient.types.ts";
import type { EmptyObject } from "type-fest";

type CreateModelCrudClientOptions<
  M extends CrudModelSpec,
  ExtendedQueriesClient extends ClientReturningOnlyPromises,
  ExtendedMutationsClient extends ClientReturningOnlyPromises,
> = {
  modelName: M["modelName"];

  /** The default batch size to use in `getAll`. Defaults to 500. */
  defaultGetAllBatchSize?: number;
  parsers: ModelCrudParserRegistry<M>;

  /**
   * Additional queries to merge into the main client. These will also have
   * auto-generated `useQuery` hooks.
   */
  additionalQueries?: (config: {
    clientLogger: ILogger;
  }) => ExtendedQueriesClient;

  /**
   * Additional mutations to merge into the main client. These will also have
   * auto-generated `useMutation` hooks.
   */
  additionalMutations?: (config: {
    clientLogger: ILogger;
  }) => ExtendedMutationsClient;

  crudFunctions: ModelCrudFunctions<M>;
};

/** Creates model crud client. */
export function createModelCrudClient<
  M extends CrudModelSpec,
  ExtendedQueriesClient extends ClientReturningOnlyPromises = EmptyObject,
  ExtendedMutationsClient extends ClientReturningOnlyPromises = EmptyObject,
>({
  modelName,
  defaultGetAllBatchSize = 500,
  parsers,
  additionalQueries,
  additionalMutations,
  crudFunctions,
}: CreateModelCrudClientOptions<
  M,
  ExtendedQueriesClient,
  ExtendedMutationsClient
>): ModelCrudClient<M, ExtendedQueriesClient, ExtendedMutationsClient> {
  const baseServiceClient = createServiceClient(`${modelName}Client`);

  return withLogger(baseServiceClient, (baseLogger: ILogger) => {
    const additionalQueriesRecord =
      additionalQueries?.({ clientLogger: baseLogger }) ?? {};
    const additionalMutationsRecord =
      additionalMutations?.({ clientLogger: baseLogger }) ?? {};
    const methodContext = {
      modelName,
      defaultGetAllBatchSize,
      parsers,
      crudFunctions,
      baseLogger,
    };

    return {
      ...baseServiceClient,
      crudFunctions,
      ...createModelCrudReadMethods(methodContext),
      ...createModelCrudWriteMethods(methodContext),
      ...additionalQueriesRecord,
      ...additionalMutationsRecord,
      parsers,
      // Using `any` here only because TypeScript is struggling with the
      // complexity of the generics and function name extractions.
      /* oxlint-disable-next-line typescript/no-explicit-any --
         Spread generic records do not type-check as the client type */
    } as any;
  });
}
