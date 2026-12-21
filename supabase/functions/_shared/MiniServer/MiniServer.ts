import { authMiddleware } from "@sbfn/_shared/authMiddleware.ts";
import { corsHeaders } from "@sbfn/_shared/cors.ts";
import { BAD_REQUEST, INTERNAL_SERVER_ERROR } from "@sbfn/_shared/httpCodes.ts";
import { parseURLPathParams } from "@sbfn/_shared/MiniServer/parseURLPathParams.ts";
import { isRedirect } from "@sbfn/_shared/MiniServer/redirect.ts";
import { responseError } from "@sbfn/_shared/MiniServer/responseError.ts";
import { responseSuccess } from "@sbfn/_shared/MiniServer/responseSuccess.ts";
import { parseBodyParams } from "@sbfn/_shared/MiniServer/RouteMethodHelpers.ts";
import { SupabaseAdmin } from "@sbfn/_shared/supabase.ts";
import { z } from "zod";
import type {
  AnyValidPathParamsRecord,
  GenericAPITypeDef,
  GenericRouteAPIRecord,
  HTTPMethod,
  URLPathPattern,
  ValidBody,
  ValidReturnType,
} from "@sbfn/_shared/MiniServer/api.types.ts";
import type {
  MiniServerAPIDef,
  MiniServerRoutesDef,
  QueryParamsSchema,
  ServerRouteHandler,
  ValidQueryParams,
} from "@sbfn/_shared/MiniServer/MiniServer.types.ts";
import type { AvaSupabaseClient } from "@sbfn/_shared/supabase.ts";
import type { User } from "@supabase/supabase-js";

type ErasedRouteHandler = ServerRouteHandler<
  HTTPMethod,
  URLPathPattern,
  ValidReturnType,
  AnyValidPathParamsRecord | undefined,
  ValidQueryParams | undefined,
  ValidBody,
  boolean
>;

type MatchedRoute = {
  handler: ErasedRouteHandler;
  pathParams: AnyValidPathParamsRecord;
};

function _parseSearchParamsFromURL<
  QParamsSchema extends QueryParamsSchema<ValidQueryParams | undefined>,
>({
  url,
  queryParamsSchema,
}: {
  url: string;
  queryParamsSchema: QParamsSchema;
}): z.infer<QParamsSchema> | undefined {
  const urlObj = new URL(url);
  const searchParams = urlObj.searchParams;

  try {
    if (searchParams.size === 0) {
      if (queryParamsSchema === undefined) {
        return undefined;
      }
      throw new Error(
        "Expected to receive query params, but none were passed.",
      );
    }

    return queryParamsSchema?.parse(Object.fromEntries(searchParams)) as
      | z.infer<QParamsSchema>
      | undefined;
  } catch (error) {
    const baseMessage = "Error parsing query params";
    if (error instanceof z.ZodError) {
      throw new Error(`${baseMessage}\n${z.prettifyError(error)}`);
    }
    if (error instanceof Error) {
      throw new Error(`${baseMessage}: ${String(error.message)}`);
    }
    throw new Error(`${baseMessage}: ${String(error)}`);
  }
}

function _findMatchingRoute(options: {
  functionName: string;
  routeNames: readonly string[];
  routeHandlers: Record<string, Record<string, ErasedRouteHandler | undefined>>;
  request: Request;
}): MatchedRoute | undefined {
  const { functionName, routeNames, routeHandlers, request } = options;
  return routeNames.reduce<MatchedRoute | undefined>((matched, routeName) => {
    if (matched) {
      return matched;
    }
    const methodHandlers = routeHandlers[routeName];
    const handler = methodHandlers?.[request.method];
    if (!handler || handler.state.method !== request.method) {
      return undefined;
    }
    const parsedPathParams = parseURLPathParams({
      pattern: `/${functionName}${handler.state.path}`,
      url: request.url,
      paramSchema: handler.state.pathParamsSchema,
    });
    if (!parsedPathParams.success) {
      return undefined;
    }
    return {
      handler,
      pathParams: parsedPathParams.params as AnyValidPathParamsRecord,
    };
  }, undefined);
}

async function _invokeMatchedRoute(options: {
  matched: MatchedRoute;
  request: Request;
  info: Deno.ServeHandlerInfo<Deno.NetAddr>;
}): Promise<Response> {
  const { matched, request, info } = options;
  const { action, querySchema, bodySchema, isJWTVerificationDisabled } =
    matched.handler.state;
  console.log(`Received request for path: '${matched.handler.state.path}'`);

  return await authMiddleware({
    request,
    skipJWTVerification: isJWTVerificationDisabled,
    callback: async ({
      req,
      supabaseClient,
      user,
    }: {
      req: Request;
      supabaseClient: AvaSupabaseClient | undefined;
      user: User | undefined;
    }) => {
      const queryParams = _parseSearchParamsFromURL({
        url: req.url,
        queryParamsSchema: querySchema,
      }) as ValidQueryParams | undefined;
      const body =
        req.method === "GET"
          ? undefined
          : await parseBodyParams(req, bodySchema);
      const response = await action({
        body,
        request: req,
        info,
        supabaseClient,
        user,
        queryParams,
        pathParams: matched.pathParams,
        supabaseAdminClient: SupabaseAdmin,
      });
      return response instanceof Response
        ? response
        : responseSuccess(response);
    },
  });
}

type ServeRequestOptions = {
  functionName: string;
  routeNames: readonly string[];
  routeHandlers: Record<string, Record<string, ErasedRouteHandler | undefined>>;
  request: Request;
  info: Deno.ServeHandlerInfo<Deno.NetAddr>;
};

async function _serveRequest(options: ServeRequestOptions): Promise<Response> {
  const { request, info, functionName, routeNames, routeHandlers } = options;
  // This is needed for functions invoked from a browser.
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  try {
    const matched = _findMatchingRoute({
      functionName,
      routeNames,
      routeHandlers,
      request,
    });
    if (matched) {
      return await _invokeMatchedRoute({ matched, request, info });
    }
    return responseError("Method not allowed", BAD_REQUEST);
  } catch (error) {
    if (isRedirect(error)) {
      return error.response;
    }
    return responseError(error, INTERNAL_SERVER_ERROR);
  }
}

/**
 * This function is used to ensure that the routes are consistent with the
 * manually-defined API type.
 *
 * All this function does is attach the routes to the function name and build
 * a new object. The primary purpose of this function is for type-checking.
 *
 * @param routesAPI - The API route definitions.
 * @returns The routes to be passed into the `MiniServer` function.
 */
export function defineRoutes<T extends GenericAPITypeDef>(
  functionName: keyof T,
  routesAPI: MiniServerRoutesDef<T[keyof T]>,
): MiniServerAPIDef<T> {
  return { [functionName]: routesAPI } as MiniServerAPIDef<T>;
}

/**
 * A small server that returns a `serve()` function which wraps the
 * `Deno.serve()` function.
 *
 * This MiniServer handles:
 * - Routing
 * - Parsing query params
 * - Providing the authenticated user and Supabase client to request handlers
 * - Adding CORS headers and handling OPTIONS requests from browsers
 */
export function MiniServer<API extends GenericRouteAPIRecord>(
  routeAPI: MiniServerAPIDef<API>,
): { serve: () => void } {
  const functionNames = Object.keys(routeAPI);
  if (functionNames.length > 1) {
    throw new Error(
      "Only one function name is allowed. All routes should be nested under it.",
    );
  }
  const functionName = functionNames[0]!;
  /* oxlint-disable-next-line avandar/no-double-assertion --
     Each route handler is typed for its own method, path, and body, and this
     erased table is the runtime dispatch over all of them, so TypeScript cannot
     prove a route-specific handler is an ErasedRouteHandler. */
  const routeHandlers = routeAPI[
    functionName as keyof typeof routeAPI
  ] as unknown as Record<
    string,
    Record<string, ErasedRouteHandler | undefined>
  >;
  const routeNames = Object.keys(routeHandlers);
  if (routeNames.length === 0) {
    throw new Error("At least one route is required.");
  }

  return {
    serve: () => {
      Deno.serve(
        async (request: Request, info: Deno.ServeHandlerInfo<Deno.NetAddr>) => {
          return _serveRequest({
            functionName,
            routeNames,
            routeHandlers,
            request,
            info,
          });
        },
      );
    },
  };
}

export {
  GET,
  PATCH,
  POST,
} from "@sbfn/_shared/MiniServer/RouteMethodHelpers.ts";
