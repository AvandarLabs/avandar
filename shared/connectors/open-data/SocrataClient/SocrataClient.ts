import { OpenDataAcquisitionFailedError } from "$/connectors/open-data/openDataErrors.ts";
import {
  SocrataCountResponseSchema,
  SocrataViewMetadataSchema,
} from "$/connectors/open-data/SocrataClient/SocrataClient.schemas.ts";
import type { OpenDataHttp } from "$/connectors/open-data/CkanClient/CkanClient.types.ts";
import type {
  SocrataClient,
  SocrataViewMetadata,
} from "$/connectors/open-data/SocrataClient/SocrataClient.types.ts";

function _trimTrailingSlash(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "");
}

async function _getSocrataJson({
  http,
  url,
  socrataDatasetId,
}: {
  http: Readonly<OpenDataHttp>;
  url: string;
  socrataDatasetId: string;
}): Promise<unknown> {
  try {
    return await http.get(url);
  } catch (cause) {
    throw new OpenDataAcquisitionFailedError(
      { code: "socrata-unreachable", socrataDatasetId },
      cause,
    );
  }
}

async function _getMetadata({
  http,
  baseUrl,
  socrataDatasetId,
}: {
  http: Readonly<OpenDataHttp>;
  baseUrl: string;
  socrataDatasetId: string;
}): Promise<SocrataViewMetadata> {
  const root = _trimTrailingSlash(baseUrl);
  const url = `${root}/api/views/${socrataDatasetId}.json`;
  const body = await _getSocrataJson({ http, url, socrataDatasetId });
  const wire = SocrataViewMetadataSchema.parse(body);
  return {
    id: wire.id,
    name: wire.name,
    rowsUpdatedAt: wire.rowsUpdatedAt,
    viewLastModified: wire.viewLastModified,
  };
}

async function _getRowCount({
  http,
  baseUrl,
  socrataDatasetId,
}: {
  http: Readonly<OpenDataHttp>;
  baseUrl: string;
  socrataDatasetId: string;
}): Promise<number> {
  const root = _trimTrailingSlash(baseUrl);
  const url = `${root}/resource/${socrataDatasetId}.json?%24select=count(*)`;
  const body = await _getSocrataJson({ http, url, socrataDatasetId });
  const [row] = SocrataCountResponseSchema.parse(body);
  return Number(row?.count ?? "0");
}

async function _getRows({
  http,
  baseUrl,
  socrataDatasetId,
  maxRows,
}: {
  http: Readonly<OpenDataHttp>;
  baseUrl: string;
  socrataDatasetId: string;
  maxRows: number;
}): Promise<string> {
  const root = _trimTrailingSlash(baseUrl);
  const url = `${root}/resource/${socrataDatasetId}.csv?%24limit=${maxRows}`;
  try {
    const bytes = await http.getBytes(url);
    return new TextDecoder().decode(bytes);
  } catch (cause) {
    throw new OpenDataAcquisitionFailedError(
      { code: "socrata-unreachable", socrataDatasetId },
      cause,
    );
  }
}

/**
 * Reads Socrata view metadata and resource rows over an injected HTTP layer.
 *
 * Stateless, and every call takes its base URL as an argument, mirroring
 * `CkanClient` exactly: one client serves every Socrata-hosted portal, from
 * `data.cityofnewyork.us` to any other government deployment of the same
 * platform.
 */
export function createSocrataClient(
  http: Readonly<OpenDataHttp>,
): SocrataClient {
  return {
    getMetadata: (args) => {
      return _getMetadata({ http, ...args });
    },
    getRowCount: (args) => {
      return _getRowCount({ http, ...args });
    },
    getRows: (args) => {
      return _getRows({ http, ...args });
    },
  };
}
