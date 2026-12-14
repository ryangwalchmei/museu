import { randomUUID } from "node:crypto";
import { beforeAll, expect, test } from "@jest/globals";
import user from "models/user";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

test("Reject missing username", async () => {
  await expect(
    user.create({
      username: "",
      email: `${randomUUID()}@example.com`,
      password: "secret",
      cpf: orchestrator.cpf.generate(false),
      address: "Rua do Museu",
      phone: "",
    }),
  ).rejects.toThrow("`username` não foi informado.");
});

test("Reject missing email", async () => {
  await expect(
    user.create({
      username: "valid_name",
      email: "",
      password: "secret",
      cpf: orchestrator.cpf.generate(false),
      address: "Rua do Museu",
      phone: "",
    }),
  ).rejects.toThrow("Email não foi informado.");
});

test("Reject missing password", async () => {
  await expect(
    user.create({
      username: "valid_name",
      email: `${randomUUID()}@example.com`,
      password: "",
      cpf: orchestrator.cpf.generate(false),
      address: "Rua do Museu",
      phone: "",
    }),
  ).rejects.toThrow("Senha não foi informada.");
});

test("Reject missing address", async () => {
  await expect(
    user.create({
      username: "valid_name",
      email: `${randomUUID()}@example.com`,
      password: "secret",
      cpf: orchestrator.cpf.generate(false),
      address: "",
      phone: "",
    }),
  ).rejects.toThrow("Endereço não foi informado.");
});

test("Reject missing CPF", async () => {
  await expect(
    user.create({
      username: "valid_name",
      email: `${randomUUID()}@example.com`,
      password: "secret",
      cpf: "",
      address: "Rua do Museu",
      phone: "",
    }),
  ).rejects.toThrow("CPF não foi informado ou inválido.");
});

test("Reject invalid CPF", async () => {
  await expect(
    user.create({
      username: "valid_name",
      email: `${randomUUID()}@example.com`,
      password: "secret",
      cpf: "11111111111",
      address: "Rua do Museu",
      phone: "",
    }),
  ).rejects.toThrow("O CPF informado é inválido.");
});

test("Reject invalid username", async () => {
  await expect(
    user.create({
      username: "invalid-name",
      email: `${randomUUID()}@example.com`,
      password: "secret",
      cpf: orchestrator.cpf.generate(false),
      address: "Rua do Museu",
      phone: "",
    }),
  ).rejects.toThrow("O username informado é inválido.");
});

test("Reject duplicate email", async () => {
  const existing = await orchestrator.createUser();
  await expect(
    user.create({
      username: "new_name",
      email: existing.email,
      password: "secret",
      cpf: orchestrator.cpf.generate(false),
      address: "Rua do Museu",
      phone: "",
    }),
  ).rejects.toThrow("O email informado já está sendo utilizado.");
});

test("Reject duplicate username", async () => {
  const existing = await orchestrator.createUser();
  await expect(
    user.create({
      username: existing.username,
      email: `${randomUUID()}@example.com`,
      password: "secret",
      cpf: orchestrator.cpf.generate(false),
      address: "Rua do Museu",
      phone: "",
    }),
  ).rejects.toThrow("O username informado já está sendo utilizado.");
});

test("Reject duplicate cpf", async () => {
  const existing = await orchestrator.createUser();
  await expect(
    user.create({
      username: "new_name",
      email: `${randomUUID()}@example.com`,
      password: "secret",
      cpf: existing.cpf!,
      address: "Rua do Museu",
      phone: "",
    }),
  ).rejects.toThrow("O CPF informado já está sendo utilizado.");
});
