import { withLogger } from "@avandar/logger";
import {
  createLocalModelCrudChangeMethods,
  createModelCrudChangeMethods,
  createModelCrudInsertMethods,
} from "@clients/ModelCrudClient/createModelCrudMethods.ts";
import { createModelCrudReadMethods } from "@clients/ModelCrudClient/createModelCrudReadMethods.ts";
import { createServiceClient } from "@clients/ServiceClient/createServiceClient.ts";
import type { ILogger } from "@avandar/logger";
import type { ModelCrudParserRegistry } from "@clients/makeParserRegistry/makeParserRegistry.ts";
import type { ModelCrudMethodContext } from "@clients/ModelCrudClient/createModelCrudMethods.ts";
import type {
  ClientReturningOnlyPromises,
  CrudModelSpec,
  LocalModelCrudClient,
  ModelCrudClient,
} from "@clients/ModelCrudClient/ModelCrudClient.types.ts";
import type {
  LocalModelCrudFunctions,
  ModelCrudFunctions,
  SharedModelCrudFunctions,
} from "@clients/ModelCrudClient/ModelCrudFunctions.types.ts";
import type { EmptyObject } from "type-fest";

type CreateModelCrudClientOptions<
  M extends CrudModelSpec,
  ExtendedQueriesClient extends ClientReturningOnlyPromises,
  ExtendedMutationsClient extends ClientReturningOnlyPromises,
  CrudFunctions extends SharedModelCrudFunctions<M>,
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

  crudFunctions: CrudFunctions;
};

/** Assembles a client from its data store and the methods that change it. */
function _buildClient<
  M extends CrudModelSpec,
  CrudFunctions extends SharedModelCrudFunctions<M>,
  Client,
>({
  options,
  createChangeMethods,
}: Readonly<{
  options: CreateModelCrudClientOptions<
    M,
    ClientReturningOnlyPromises,
    ClientReturningOnlyPromises,
    CrudFunctions
  >;
  createChangeMethods: (
    ctx: Readonly<ModelCrudMethodContext<M, CrudFunctions>>,
  ) => object;
}>): Client {
  const { modelName, parsers, crudFunctions } = options;
  const baseServiceClient = createServiceClient(`${modelName}Client`);

  return withLogger(baseServiceClient, (baseLogger: ILogger) => {
    const additionalQueriesRecord =
      options.additionalQueries?.({ clientLogger: baseLogger }) ?? {};
    const additionalMutationsRecord =
      options.additionalMutations?.({ clientLogger: baseLogger }) ?? {};
    const methodContext = {
      modelName,
      defaultGetAllBatchSize: options.defaultGetAllBatchSize ?? 500,
      parsers,
      crudFunctions,
      baseLogger,
    };

    return {
      ...baseServiceClient,
      crudFunctions,
      ...createModelCrudReadMethods(methodContext),
      ...createModelCrudInsertMethods(methodContext),
      ...createChangeMethods(methodContext),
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

/**
 * Creates the client of a model whose records other people can change too. Its
 * `update`, `delete` and `bulkDelete` name the records that the person saw.
 */
export function createModelCrudClient<
  M extends CrudModelSpec,
  ExtendedQueriesClient extends ClientReturningOnlyPromises = EmptyObject,
  ExtendedMutationsClient extends ClientReturningOnlyPromises = EmptyObject,
>(
  options: CreateModelCrudClientOptions<
    M,
    ExtendedQueriesClient,
    ExtendedMutationsClient,
    ModelCrudFunctions<M>
  >,
): ModelCrudClient<M, ExtendedQueriesClient, ExtendedMutationsClient> {
  return _buildClient<
    M,
    ModelCrudFunctions<M>,
    ModelCrudClient<M, ExtendedQueriesClient, ExtendedMutationsClient>
  >({ options, createChangeMethods: createModelCrudChangeMethods });
}

/**
 * Creates the client of a model whose records exist only on this computer. Its
 * `update`, `delete` and `bulkDelete` take IDs, because nobody else can change
 * a record between the time it was read and the time it is written.
 */
export function createLocalModelCrudClient<
  M extends CrudModelSpec,
  ExtendedQueriesClient extends ClientReturningOnlyPromises = EmptyObject,
  ExtendedMutationsClient extends ClientReturningOnlyPromises = EmptyObject,
>(
  options: CreateModelCrudClientOptions<
    M,
    ExtendedQueriesClient,
    ExtendedMutationsClient,
    LocalModelCrudFunctions<M>
  >,
): LocalModelCrudClient<M, ExtendedQueriesClient, ExtendedMutationsClient> {
  return _buildClient<
    M,
    LocalModelCrudFunctions<M>,
    LocalModelCrudClient<M, ExtendedQueriesClient, ExtendedMutationsClient>
  >({ options, createChangeMethods: createLocalModelCrudChangeMethods });
}
