import type { ChatAPI } from "@sbfn/chat/ChatRoutes.types";
import type { ConnectorsApi } from "@sbfn/connectors/ConnectorRoutes/ConnectorRoutes.types";
import type { DashboardsApi } from "@sbfn/dashboards/DashboardsRoutes/DashboardsRoutes.types";
import type { GeocodeAPI } from "@sbfn/geocode/GeocodeRoutes/GeocodeRoutes.types";
import type { GoogleAuthCallbackAPI } from "@sbfn/google-auth-callback/GoogleAuthCallbackRoutes.types";
import type { GoogleAuthAPI } from "@sbfn/google-auth/GoogleAuthRoutes.types";
import type { GoogleSheetsAPI } from "@sbfn/google-sheets/GoogleSheetsRoutes/GoogleSheetsRoutes.types";
import type { HealthzAPI } from "@sbfn/healthz/HealthzRoutes.types";
import type { JobsAPI } from "@sbfn/jobs/JobsRoutes/JobsRoutes.types";
import type { OpenDataAPI } from "@sbfn/open-data/OpenDataRoutes.types";
import type { PolarPublicAPI } from "@sbfn/polar-public/PolarPublicRoutes.types";
import type { QueriesAPI } from "@sbfn/queries/QueriesRoutes.types";
import type { SubscriptionsAPI } from "@sbfn/subscriptions/SubscriptionsRoutes.types";
import type { SupportAPI } from "@sbfn/support/SupportRoutes.types";
import type { WorkspacesAPI } from "@sbfn/workspaces/WorkspacesRoutes.types";
import type { Simplify } from "type-fest";

/** Public type for HTTP method. */
export type HTTPMethod = "GET" | "POST" | "PUT" | "DELETE" | "PATCH";

/**
 * Any new APIs that get added to the supabase/functions directory should
 * be added here.
 */
type FullAPI = SupportAPI &
  HealthzAPI &
  QueriesAPI &
  ChatAPI &
  DashboardsApi &
  ConnectorsApi &
  WorkspacesAPI &
  GoogleAuthAPI &
  GoogleAuthCallbackAPI &
  GoogleSheetsAPI &
  GeocodeAPI &
  JobsAPI &
  OpenDataAPI &
  PolarPublicAPI &
  SubscriptionsAPI;

type FlattenedAPI = {
  [FnName in Extract<keyof FullAPI, string>]: {
    [
      RouteName in Extract<
        keyof FullAPI[FnName],
        string
      > as `${FnName}${RouteName}`
    ]: FullAPI[FnName][RouteName];
  };
}[Extract<keyof FullAPI, string>];

type UnionToIntersection<U> =
  /* oxlint-disable-next-line typescript/no-explicit-any --
     Distributes over each route in the union */
  (U extends any ? (k: U) => void : never) extends (k: infer I) => void
    ? I
    : never;

/** Public type for API. */
export type API = Simplify<UnionToIntersection<FlattenedAPI>>;

/** Payload returned by APIClient after a successful edge request. */
export type APIReturnType<
  Route extends keyof API,
  Method extends HTTPMethod,
> = Method extends keyof API[Route]
  ? "clientReturnType" extends keyof API[Route][Method]
    ? API[Route][Method]["clientReturnType"]
    : "returnType" extends keyof API[Route][Method]
      ? API[Route][Method]["returnType"]
      : never
  : never;

/** Public type for API route. */
export type APIRoute<Route extends keyof API, Method extends HTTPMethod> = {
  route: Route;
  method: Method;
};

/** Inputs accepted by API query. */
export type APIQueryParams<
  Route extends keyof API,
  Method extends HTTPMethod,
> = Method extends keyof API[Route]
  ? "queryParams" extends keyof API[Route][Method]
    ? API[Route][Method]["queryParams"]
    : undefined
  : undefined;

/** Inputs accepted by API path. */
export type APIPathParams<
  Route extends keyof API,
  Method extends HTTPMethod,
> = Method extends keyof API[Route]
  ? "pathParams" extends keyof API[Route][Method]
    ? API[Route][Method]["pathParams"]
    : undefined
  : undefined;

/** Public type for API body. */
export type APIBody<
  Route extends keyof API,
  Method extends HTTPMethod,
> = Method extends keyof API[Route]
  ? "body" extends keyof API[Route][Method]
    ? API[Route][Method]["body"]
    : undefined
  : undefined;
