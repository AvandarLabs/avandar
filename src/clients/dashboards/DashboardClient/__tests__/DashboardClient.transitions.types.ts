/** Types of the DashboardClient snapshot transition doubles. */
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { dbFromMock } from "@/clients/dashboards/DashboardClient/__tests__/DashboardClient.transitions.fixtures";

/** What the client spec's `mutations` receives from the CRUD stand-in. */
export type MockClientConfig = {
  clientLogger: {
    appendName: () => { log: () => void; warn: () => void };
  };
  dbClient: { from: typeof dbFromMock };
  parsers: {
    fromDBReadToModelRead: (dashboard: Dashboard.T) => Dashboard.T;
    fromModelUpdateToDBUpdate: (
      dashboard: Partial<Dashboard.T>,
    ) => Partial<Dashboard.T>;
  };
};
