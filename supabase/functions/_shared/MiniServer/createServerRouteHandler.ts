import {
  object,
  record,
  string,
  never as zNever,
  ZodType,
  undefined as zUndefined,
} from "npm:zod@4";
import type {
  AnyValidPathParamsRecord,
  HTTPMethod,
  UnknownRecord,
  URLPathPattern,
  ValidBody,
  ValidPathParams,
  ValidReturnType,
} from "@sbfn/_shared/MiniServer/api.types.ts";
import type {
  HTTPMethodActionFn,
  HTTPMethodActionFnOptions,
  InferBody,
  InferredRouteQueryParams,
  ServerRouteHandler,
  ValidBodySchema,
  ValidQueryParams,
  ValidQueryParamsSchemaShape,
} from "@sbfn/_shared/MiniServer/MiniServer.types.ts";
import type {
  ValidPathParamsSchema,
  ValidPathParamsSchemaShape,
} from "@sbfn/_shared/MiniServer/parseURLPathParams.ts";
import type { z } from "npm:zod@4";

/** Zod schema accepted regardless of its input and output types. */
/* oxlint-disable-next-line typescript/no-explicit-any --
   Matches a Zod schema of any output and input types */
export type AnyZodType = ZodType<any, any>;

type DefaultBody<Method extends HTTPMethod> = Method extends "GET"
  ? undefined
  : Record<string, never>;

type DefaultRouteHandler<
  Method extends HTTPMethod,
  Path extends URLPathPattern,
  ReturnType extends ValidReturnType,
  PathParams extends ValidPathParams<Path> | undefined,
> = ServerRouteHandler<
  Method,
  Path,
  ReturnType,
  PathParams,
  undefined,
  DefaultBody<Method>,
  false
>;

type BodySchemaResult<
  Method extends HTTPMethod,
  Path extends URLPathPattern,
  ReturnType extends ValidReturnType,
  PathParams extends ValidPathParams<Path> | undefined,
  QueryParams extends ValidQueryParams | undefined,
  NewBodySchema extends ValidBodySchema,
  IsJWTVerificationDisabled extends boolean,
> = Method extends "GET"
  ? never
  : ServerRouteHandler<
      Method,
      Path,
      ReturnType,
      PathParams,
      QueryParams,
      InferBody<NewBodySchema>,
      IsJWTVerificationDisabled
    >;

/** Action not implemented available to mini server callers. */
export function actionNotImplemented<
  PathParams extends AnyValidPathParamsRecord | undefined,
  QueryParams extends ValidQueryParams | undefined,
  Body = never,
  IsJWTVerificationDisabled extends boolean = false,
  ReturnType extends ValidReturnType = UnknownRecord,
>(
  _params: HTTPMethodActionFnOptions<
    PathParams,
    QueryParams,
    Body,
    IsJWTVerificationDisabled
  >,
): ReturnType {
  throw new Error("Not implemented");
}

function _isZodType(value: unknown): value is AnyZodType {
  return (
    value !== null && typeof value === "object" && value instanceof ZodType
  );
}

type HandlerState<
  Method extends HTTPMethod,
  Path extends URLPathPattern,
  ReturnType extends ValidReturnType,
  PathParams extends ValidPathParams<Path> | undefined,
  QueryParams extends ValidQueryParams | undefined,
  Body extends ValidBody,
  IsJWTVerificationDisabled extends boolean,
> = ServerRouteHandler<
  Method,
  Path,
  ReturnType,
  PathParams,
  QueryParams,
  Body,
  IsJWTVerificationDisabled
>["state"];

function _makeBodySchemaSetter<
  M extends HTTPMethod,
  P extends URLPathPattern,
  R extends ValidReturnType,
  PP extends ValidPathParams<P> | undefined,
  QP extends ValidQueryParams | undefined,
  B extends ValidBody,
  J extends boolean,
>(
  state: HandlerState<M, P, R, PP, QP, B, J>,
): ServerRouteHandler<M, P, R, PP, QP, B, J>["bodySchema"] {
  // GET methods do not support changing the body schema, so we make an
  // explicit check for that at the type level and in the implementation.
  return <NewBodySchema extends ValidBodySchema>(
    newBodySchema: NewBodySchema,
  ): BodySchemaResult<M, P, R, PP, QP, NewBodySchema, J> => {
    if (state.method === "GET") {
      throw new Error("GET methods do not support changing the body schema");
    }
    return createServerRouteHandler({
      ...state,
      bodySchema: _isZodType(newBodySchema)
        ? newBodySchema
        : object(newBodySchema),
      // Changing the body schema resets any previously set action.
      action: actionNotImplemented as HTTPMethodActionFn<
        PP,
        QP,
        z.infer<NewBodySchema>,
        J,
        R
      >,
    }) as BodySchemaResult<M, P, R, PP, QP, NewBodySchema, J>;
  };
}

function _makeQuerySchemaSetter<
  M extends HTTPMethod,
  P extends URLPathPattern,
  R extends ValidReturnType,
  PP extends ValidPathParams<P> | undefined,
  QP extends ValidQueryParams | undefined,
  B extends ValidBody,
  J extends boolean,
>(
  state: HandlerState<M, P, R, PP, QP, B, J>,
): ServerRouteHandler<M, P, R, PP, QP, B, J>["querySchema"] {
  return <NewQueryParamsSchemaShape extends ValidQueryParamsSchemaShape<QP>>(
    newQueryParamsSchemaShape: NewQueryParamsSchemaShape,
  ) => {
    return createServerRouteHandler({
      ...state,
      /* oxlint-disable-next-line typescript/no-explicit-any --
         `object()` of a generic shape does not match its schema type */
      querySchema: object(newQueryParamsSchemaShape) as any,
      action: actionNotImplemented as HTTPMethodActionFn<
        PP,
        InferredRouteQueryParams<NewQueryParamsSchemaShape>,
        B,
        J,
        R
      >,
    });
  };
}

/** Creates a chainable MiniServer route handler around immutable state. */
export function createServerRouteHandler<
  M extends HTTPMethod,
  P extends URLPathPattern,
  R extends ValidReturnType,
  PP extends ValidPathParams<P> | undefined,
  QP extends ValidQueryParams | undefined,
  B extends ValidBody,
  J extends boolean = false,
>(
  state: HandlerState<M, P, R, PP, QP, B, J>,
): ServerRouteHandler<M, P, R, PP, QP, B, J> {
  return {
    state,
    bodySchema: _makeBodySchemaSetter(state),
    querySchema: _makeQuerySchemaSetter(state),
    disableJWTVerification: () => {
      return createServerRouteHandler({
        ...state,
        isJWTVerificationDisabled: true,
        action: actionNotImplemented as HTTPMethodActionFn<PP, QP, B, true, R>,
      });
    },
    action: (action) => {
      return createServerRouteHandler({ ...state, action });
    },
  };
}

/** Creates a default MiniServer route handler for a method and path pattern. */
export function createDefaultRouteHandler<
  Method extends HTTPMethod,
  Path extends URLPathPattern,
  ReturnType extends ValidReturnType,
  PathParams extends ValidPathParams<Path> | undefined,
>(options: {
  method: Method;
  path: Path;
  pathSchema?: ValidPathParamsSchemaShape<PathParams>;
}): DefaultRouteHandler<Method, Path, ReturnType, PathParams> {
  const { method, path, pathSchema } = options;

  return createServerRouteHandler({
    method,
    path,
    pathParamsSchema: (pathSchema
      ? object(pathSchema)
      : undefined) as ValidPathParamsSchema<PathParams>,
    querySchema: undefined,
    /* oxlint-disable-next-line avandar/no-double-assertion --
       The body schema is chosen by the method at runtime, so its output type
       is a union that TypeScript cannot relate to DefaultBody<Method>. */
    bodySchema: (method === "GET"
      ? zUndefined()
      : record(string(), zNever())) as unknown as ZodType<
      DefaultBody<Method>,
      /* oxlint-disable-next-line typescript/no-explicit-any --
         Matches `bodySchema`'s open input type */
      any
    >,
    action: actionNotImplemented as HTTPMethodActionFn<
      AnyValidPathParamsRecord | undefined,
      undefined,
      DefaultBody<Method>,
      false,
      ReturnType
    >,
    isJWTVerificationDisabled: false,
  }) as DefaultRouteHandler<Method, Path, ReturnType, PathParams>;
}
