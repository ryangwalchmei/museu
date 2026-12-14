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
      `${webserver.origin}/api/v1/user-invitations/accept`,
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
      `${webserver.origin}/api/v1/user-invitations/accept`,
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
      `${webserver.origin}/api/v1/user-invitations/accept`,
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
  test("Reject invalid username", async () => {
    const { token } = await orchestrator.createUserInvitation();
    const response = await fetch(
      `${webserver.origin}/api/v1/user-invitations/accept`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          username: "invalid-name",
          password: "valid-password",
          address: "Rua do Museu",
          cpf: orchestrator.cpf.generate(false),
        }),
      },
    );
    const responseBody = await response.json();
    expect(response.status).toBe(400);
    expect(responseBody).toEqual({
      name: "ValidationError",
      message: "O username informado é inválido.",
      action: "Informe até 30 letras, números ou sublinhados.",
      status_code: 400,
    });
  });
  test("Reject empty password", async () => {
    const { token } = await orchestrator.createUserInvitation();
    const response = await fetch(
      `${webserver.origin}/api/v1/user-invitations/accept`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          username: "valid_invitee",
          password: "",
          address: "Rua do Museu",
          cpf: orchestrator.cpf.generate(false),
        }),
      },
    );
    const responseBody = await response.json();
    expect(response.status).toBe(400);
    expect(responseBody).toEqual({
      name: "ValidationError",
      message: "Senha inválida.",
      action: "Informe uma senha de até 72 bytes.",
      status_code: 400,
    });
  });
  test("Reject password above bcrypt byte limit", async () => {
    const { token } = await orchestrator.createUserInvitation();
    const response = await fetch(
      `${webserver.origin}/api/v1/user-invitations/accept`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          username: "valid_invitee",
          password: "á".repeat(37),
          address: "Rua do Museu",
          cpf: orchestrator.cpf.generate(false),
        }),
      },
    );
    const responseBody = await response.json();
    expect(response.status).toBe(400);
    expect(responseBody).toEqual({
      name: "ValidationError",
      message: "Senha inválida.",
      action: "Informe uma senha de até 72 bytes.",
      status_code: 400,
    });
  });
  test("Reject missing address", async () => {
    const { token } = await orchestrator.createUserInvitation();
    const response = await fetch(
      `${webserver.origin}/api/v1/user-invitations/accept`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          username: "valid_invitee",
          password: "valid-password",
          address: "",
          cpf: orchestrator.cpf.generate(false),
        }),
      },
    );
    const responseBody = await response.json();
    expect(response.status).toBe(400);
    expect(responseBody).toEqual({
      name: "ValidationError",
      message: "Endereço inválido.",
      action: "Informe um endereço de até 2000 caracteres.",
      status_code: 400,
    });
  });
  test("Reject invalid CPF", async () => {
    const { token } = await orchestrator.createUserInvitation();
    const response = await fetch(
      `${webserver.origin}/api/v1/user-invitations/accept`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          username: "valid_invitee",
          password: "valid-password",
          address: "Rua do Museu",
          cpf: "11111111111",
        }),
      },
    );
    const responseBody = await response.json();
    expect(response.status).toBe(400);
    expect(responseBody).toEqual({
      name: "ValidationError",
      message: "O CPF informado é inválido.",
      action: "Insira um CPF válido para realizar esta operação.",
      status_code: 400,
    });
  });
});
