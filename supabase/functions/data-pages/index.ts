import { MiniServer } from "@sbfn/_shared/MiniServer/MiniServer.ts";
import { DataPagesRoutes } from "@sbfn/data-pages/DataPagesRoutes/DataPagesRoutes.ts";

MiniServer(DataPagesRoutes).serve();
