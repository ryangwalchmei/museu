import retry from "async-retry";
import database from "infra/database";
import webserver from "infra/webserver";
import migrator from "models/migrator";
import { emailHttpUrl } from "./email.orchestrator";

async function waitForAllServices() {
  await waitForWebServer();
  await waitForEmailServer();
  await waitForStorageServer();

  async function waitForWebServer() {
    return retry(fetchStatusPage, {
      retries: 100,
      maxTimeout: 1000,
    });

    async function fetchStatusPage() {
      const response = await fetch(`${webserver.origin}/api/v1/status`);

      if (response.status !== 200) {
        throw Error();
      }
    }
  }

  async function waitForEmailServer() {
    return retry(fetchEmailPage, {
      retries: 100,
      maxTimeout: 1000,
    });

    async function fetchEmailPage() {
      const response = await fetch(emailHttpUrl);

      if (response.status !== 200) {
        throw Error();
      }
    }
  }

  async function waitForStorageServer() {
    return retry(fetchStoragePage, {
      retries: 100,
      maxTimeout: 1000,
    });
    async function fetchStoragePage() {
      const localStorageHttpUrl = process.env.LOCAL_STORAGE_ENDPOINT;
      const response = await fetch(`${localStorageHttpUrl}/health`);

      if (response.status !== 200) {
        throw Error();
      }
    }
  }
}

async function runPendingMigrations() {
  await migrator.runPendingMigrations();
}

async function clearDatabase() {
  await database.query("drop schema public cascade; create schema public;");
}
const orchestrator = {
  waitForAllServices,
  runPendingMigrations,
  clearDatabase,
};

export default orchestrator;
