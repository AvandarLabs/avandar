import { MiniServer } from "@sbfn/_shared/MiniServer/MiniServer.ts";
import { JobsRoutes } from "@sbfn/jobs/JobsRoutes/JobsRoutes.ts";

MiniServer(JobsRoutes).serve();
