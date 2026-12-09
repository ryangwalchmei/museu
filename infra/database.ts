import {
  Client,
  QueryConfig,
  QueryResult,
  QueryResultRow,
  type ClientConfig,
} from "pg";
import { ServiceError } from "./errors";

async function query<T extends QueryResultRow>(
  query: string | QueryConfig,
): Promise<QueryResult<T>> {
  const client = await getNewClient();

  try {
    return await client.query<T>(query);
  } catch (error) {
    throw new ServiceError({
      message: "Erro na conexão com Banco ou na Query.",
      cause: error,
    });
  } finally {
    await client.end();
  }
}

async function getNewClient(
  options: Pick<ClientConfig, "connectionTimeoutMillis" | "query_timeout"> = {},
): Promise<Client> {
  const client = new Client({
    host: process.env.POSTGRES_HOST,
    port: Number(process.env.POSTGRES_PORT),
    user: process.env.POSTGRES_USER,
    database: process.env.POSTGRES_DB,
    password: process.env.POSTGRES_PASSWORD,
    ssl: getSSLValues(),
    ...options,
  });

  try {
    await client.connect();
  } catch (error) {
    await client.end().catch(() => {});
    throw error;
  }

  return client;
}

function getSSLValues() {
  if (process.env.POSTGRES_CA) {
    return {
      ca: process.env.POSTGRES_CA,
    };
  }

  return process.env.NODE_ENV === "production";
}

const database = {
  query,
  getNewClient,
};

export default database;
