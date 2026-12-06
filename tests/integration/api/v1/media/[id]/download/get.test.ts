import { afterAll, beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import media from "models/core/media";
import { randomUUID } from "node:crypto";
import orchestrator from "tests/orchestrator";

let canCleanStorage = false;

beforeAll(async () => {
  canCleanStorage = true;
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
  await orchestrator.deleteAllStorageObjects();
});

afterAll(async () => {
  if (canCleanStorage) {
    await orchestrator.deleteAllStorageObjects();
  }
});

describe("GET /api/v1/media/[id]/download", () => {
  describe("Anonymous user", () => {
    test("Should not be able to read media", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/media/${randomUUID()}/download`,
        {
          method: "GET",
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(403);

      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:media:public".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to read media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${randomUUID()}/download`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(403);

      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:media:public".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Download private media through a signed URL", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const created = await orchestrator.createMedia({
        publication_allowed: false,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}/download`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual({
        url: expect.any(String),
        expires_in: 3600,
      });

      expect(response.headers.get("cache-control")).toBe("private, no-store");
      const signedUrl = new URL(responseBody.url);
      expect(signedUrl.origin).toBe(
        new URL(process.env.STORAGE_ENDPOINT!).origin,
      );
      expect(decodeURIComponent(signedUrl.pathname)).toContain(
        created.storage_key,
      );
      expect(signedUrl.searchParams.get("X-Amz-Algorithm")).toBe(
        "AWS4-HMAC-SHA256",
      );
      expect(signedUrl.searchParams.get("X-Amz-Signature")).toMatch(
        /^[a-f0-9]{64}$/,
      );
      expect(signedUrl.searchParams.get("X-Amz-Expires")).toBe("3600");
      const fileResponse = await fetch(responseBody.url);
      const fileBody = Buffer.from(await fileResponse.arrayBuffer());
      expect(fileResponse.status).toBe(200);
      expect(fileResponse.headers.get("content-type")).toContain("image/png");
      expect(fileBody).toEqual(orchestrator.getTestImageBuffer());
    });

    test("Download public media with the public permission", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media:public"],
      });
      const created = await orchestrator.createMedia({
        publication_allowed: true,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}/download`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual({
        url: expect.any(String),
        expires_in: 3600,
      });

      expect(response.headers.get("cache-control")).toBe("private, no-store");
      const signedUrl = new URL(responseBody.url);
      expect(signedUrl.origin).toBe(
        new URL(process.env.STORAGE_ENDPOINT!).origin,
      );
      expect(decodeURIComponent(signedUrl.pathname)).toContain(
        created.storage_key,
      );
      expect(signedUrl.searchParams.get("X-Amz-Algorithm")).toBe(
        "AWS4-HMAC-SHA256",
      );
      expect(signedUrl.searchParams.get("X-Amz-Signature")).toMatch(
        /^[a-f0-9]{64}$/,
      );
      expect(signedUrl.searchParams.get("X-Amz-Expires")).toBe("3600");
      const fileResponse = await fetch(responseBody.url);
      const fileBody = Buffer.from(await fileResponse.arrayBuffer());
      expect(fileResponse.status).toBe(200);
      expect(fileResponse.headers.get("content-type")).toContain("image/png");
      expect(fileBody).toEqual(orchestrator.getTestImageBuffer());
    });

    test("Download public media with the full read permission", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const created = await orchestrator.createMedia({
        publication_allowed: true,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}/download`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual({
        url: expect.any(String),
        expires_in: 3600,
      });

      expect(response.headers.get("cache-control")).toBe("private, no-store");
      const signedUrl = new URL(responseBody.url);
      expect(signedUrl.origin).toBe(
        new URL(process.env.STORAGE_ENDPOINT!).origin,
      );
      expect(decodeURIComponent(signedUrl.pathname)).toContain(
        created.storage_key,
      );
      expect(signedUrl.searchParams.get("X-Amz-Algorithm")).toBe(
        "AWS4-HMAC-SHA256",
      );
      expect(signedUrl.searchParams.get("X-Amz-Signature")).toMatch(
        /^[a-f0-9]{64}$/,
      );
      expect(signedUrl.searchParams.get("X-Amz-Expires")).toBe("3600");
      const fileResponse = await fetch(responseBody.url);
      const fileBody = Buffer.from(await fileResponse.arrayBuffer());
      expect(fileResponse.status).toBe(200);
      expect(fileResponse.headers.get("content-type")).toContain("image/png");
      expect(fileBody).toEqual(orchestrator.getTestImageBuffer());
    });

    test("Use a custom expiration", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const created = await orchestrator.createMedia({
        publication_allowed: false,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}/download?expires_in=300`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual({
        url: expect.any(String),
        expires_in: 300,
      });

      expect(response.headers.get("cache-control")).toBe("private, no-store");
      const signedUrl = new URL(responseBody.url);
      expect(signedUrl.origin).toBe(
        new URL(process.env.STORAGE_ENDPOINT!).origin,
      );
      expect(decodeURIComponent(signedUrl.pathname)).toContain(
        created.storage_key,
      );
      expect(signedUrl.searchParams.get("X-Amz-Algorithm")).toBe(
        "AWS4-HMAC-SHA256",
      );
      expect(signedUrl.searchParams.get("X-Amz-Signature")).toMatch(
        /^[a-f0-9]{64}$/,
      );
      expect(signedUrl.searchParams.get("X-Amz-Expires")).toBe("300");
      const fileResponse = await fetch(responseBody.url);
      const fileBody = Buffer.from(await fileResponse.arrayBuffer());
      expect(fileResponse.status).toBe(200);
      expect(fileResponse.headers.get("content-type")).toContain("image/png");
      expect(fileBody).toEqual(orchestrator.getTestImageBuffer());
    });

    test("Accept the minimum expiration", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const created = await orchestrator.createMedia({
        publication_allowed: false,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}/download?expires_in=1`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual({ url: expect.any(String), expires_in: 1 });

      expect(response.headers.get("cache-control")).toBe("private, no-store");
      const signedUrl = new URL(responseBody.url);
      expect(signedUrl.origin).toBe(
        new URL(process.env.STORAGE_ENDPOINT!).origin,
      );
      expect(decodeURIComponent(signedUrl.pathname)).toContain(
        created.storage_key,
      );
      expect(signedUrl.searchParams.get("X-Amz-Algorithm")).toBe(
        "AWS4-HMAC-SHA256",
      );
      expect(signedUrl.searchParams.get("X-Amz-Signature")).toMatch(
        /^[a-f0-9]{64}$/,
      );
      expect(signedUrl.searchParams.get("X-Amz-Expires")).toBe("1");
    });

    test("Accept the maximum expiration", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const created = await orchestrator.createMedia({
        publication_allowed: false,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}/download?expires_in=604800`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual({
        url: expect.any(String),
        expires_in: 604800,
      });

      expect(response.headers.get("cache-control")).toBe("private, no-store");
      const signedUrl = new URL(responseBody.url);
      expect(signedUrl.origin).toBe(
        new URL(process.env.STORAGE_ENDPOINT!).origin,
      );
      expect(decodeURIComponent(signedUrl.pathname)).toContain(
        created.storage_key,
      );
      expect(signedUrl.searchParams.get("X-Amz-Algorithm")).toBe(
        "AWS4-HMAC-SHA256",
      );
      expect(signedUrl.searchParams.get("X-Amz-Signature")).toMatch(
        /^[a-f0-9]{64}$/,
      );
      expect(signedUrl.searchParams.get("X-Amz-Expires")).toBe("604800");
      const fileResponse = await fetch(responseBody.url);
      const fileBody = Buffer.from(await fileResponse.arrayBuffer());
      expect(fileResponse.status).toBe(200);
      expect(fileResponse.headers.get("content-type")).toContain("image/png");
      expect(fileBody).toEqual(orchestrator.getTestImageBuffer());
    });

    test("Hide private media from a user with only public read permission", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media:public"],
      });
      const created = await orchestrator.createMedia({
        publication_allowed: false,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}/download`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(404);

      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "A mídia informada não foi encontrada.",
        action: "Verifique se os parâmetros enviados na consulta estão certos.",
        status_code: 404,
      });
    });

    test("Check visibility before validating expiration", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media:public"],
      });
      const created = await orchestrator.createMedia({
        publication_allowed: false,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}/download?expires_in=invalid`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(404);

      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "A mídia informada não foi encontrada.",
        action: "Verifique se os parâmetros enviados na consulta estão certos.",
        status_code: 404,
      });
    });

    test("Reject an invalid media ID with read:media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/invalid-id/download`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "ID da mídia inválido.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
    });

    test("Reject a nonexistent media ID with read:media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${randomUUID()}/download`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(404);

      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "A mídia informada não foi encontrada.",
        action: "Verifique se o ID informado está correto.",
        status_code: 404,
      });
    });

    test("Do not issue a new signed URL for deleted media with read:media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const created = await orchestrator.createMedia({
        publication_allowed: true,
      });
      await media.softDelete(created.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}/download`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(404);

      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "A mídia informada não foi encontrada.",
        action: "Verifique se o ID informado está correto.",
        status_code: 404,
      });
    });

    test("Reject an invalid media ID with read:media:public", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media:public"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/invalid-id/download`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "ID da mídia inválido.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
    });

    test("Reject a nonexistent media ID with read:media:public", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media:public"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${randomUUID()}/download`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(404);

      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "A mídia informada não foi encontrada.",
        action: "Verifique se o ID informado está correto.",
        status_code: 404,
      });
    });

    test("Do not issue a new signed URL for deleted media with read:media:public", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media:public"],
      });
      const created = await orchestrator.createMedia({
        publication_allowed: true,
      });
      await media.softDelete(created.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}/download`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(404);

      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "A mídia informada não foi encontrada.",
        action: "Verifique se o ID informado está correto.",
        status_code: 404,
      });
    });

    test("Reject zero expiration", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}/download?expires_in=0`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Tempo de expiração inválido.",
        action: "Informe um tempo entre 1 e 604800 segundos.",
        status_code: 400,
      });
    });

    test("Reject negative expiration", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}/download?expires_in=-1`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Tempo de expiração inválido.",
        action: "Informe um tempo entre 1 e 604800 segundos.",
        status_code: 400,
      });
    });

    test("Reject fractional expiration", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}/download?expires_in=1.5`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Tempo de expiração inválido.",
        action: "Informe um tempo entre 1 e 604800 segundos.",
        status_code: 400,
      });
    });

    test("Reject over-limit expiration", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}/download?expires_in=604801`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Tempo de expiração inválido.",
        action: "Informe um tempo entre 1 e 604800 segundos.",
        status_code: 400,
      });
    });

    test("Reject non-numeric expiration", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}/download?expires_in=abc`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Tempo de expiração inválido.",
        action: "Informe um tempo entre 1 e 604800 segundos.",
        status_code: 400,
      });
    });

    test("Reject empty expiration", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}/download?expires_in=`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Tempo de expiração inválido.",
        action: "Informe um tempo entre 1 e 604800 segundos.",
        status_code: 400,
      });
    });

    test("Reject scientific notation expiration", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}/download?expires_in=1e3`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Tempo de expiração inválido.",
        action: "Informe um tempo entre 1 e 604800 segundos.",
        status_code: 400,
      });
    });

    test("Reject repeated expiration", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}/download?expires_in=300&expires_in=600`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Tempo de expiração inválido.",
        action: "Informe um tempo entre 1 e 604800 segundos.",
        status_code: 400,
      });
    });
    test("Download as an attachment with the original Unicode filename", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const created = await orchestrator.createMedia({
        original_filename: "Flora – documentação.png",
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}/download?attachment=true`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();

      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        url: expect.any(String),
        expires_in: 3600,
      });
      const disposition = `attachment; filename*=UTF-8''${encodeURIComponent(created.original_filename)}`;
      expect(
        new URL(responseBody.url).searchParams.get(
          "response-content-disposition",
        ),
      ).toBe(disposition);

      const fileResponse = await fetch(responseBody.url);
      const fileBody = Buffer.from(await fileResponse.arrayBuffer());
      expect(fileResponse.status).toBe(200);
      expect(fileResponse.headers.get("content-disposition")).toBe(disposition);
      expect(fileBody).toEqual(orchestrator.getTestImageBuffer());
    });

    test("Keep preview URLs inline when attachment is false", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}/download?attachment=false`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();

      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        url: expect.any(String),
        expires_in: 3600,
      });
      expect(
        new URL(responseBody.url).searchParams.has(
          "response-content-disposition",
        ),
      ).toBe(false);
    });

    test("Reject an invalid attachment option", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}/download?attachment=yes`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();

      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Opção de download inválida.",
        action: "Informe true ou false para attachment.",
        status_code: 400,
      });
    });
  });
});
