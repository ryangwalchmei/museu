import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("Anonymous user", () => {
  test("Reject missing token", async () => {
    const response = await fetch(
      `${webserver.origin}/api/v1/user-invitations/validate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      },
    );
    const responseBody = await response.json();
    expect(response.status).toBe(404);
    expect(responseBody).toEqual({
      name: "NotFoundError",
      message: "Convite inválido ou indisponível.",
      action: "Solicite um novo convite ao administrador.",
      status_code: 404,
    });
  });
  test("Reject malformed token", async () => {
    const response = await fetch(
      `${webserver.origin}/api/v1/user-invitations/validate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "bad" }),
      },
    );
    const responseBody = await response.json();
    expect(response.status).toBe(404);
    expect(responseBody).toEqual({
      name: "NotFoundError",
      message: "Convite inválido ou indisponível.",
      action: "Solicite um novo convite ao administrador.",
      status_code: 404,
    });
  });
  test("Reject unknown token", async () => {
    const response = await fetch(
      `${webserver.origin}/api/v1/user-invitations/validate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "a".repeat(64) }),
      },
    );
    const responseBody = await response.json();
    expect(response.status).toBe(404);
    expect(responseBody).toEqual({
      name: "NotFoundError",
      message: "Convite inválido ou indisponível.",
      action: "Solicite um novo convite ao administrador.",
      status_code: 404,
    });
  });
});
