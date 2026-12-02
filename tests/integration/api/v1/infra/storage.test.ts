import { beforeAll, describe, expect, test } from "@jest/globals";

import { ServiceError, ValidationError } from "infra/errors";
import storage from "infra/storage";
import { randomUUID } from "node:crypto";
import orchestrator from "tests/orchestrator";

const prefix = `tests/storage/${randomUUID()}/`;

beforeAll(async () => {
  await orchestrator.waitForAllServices();
});

// afterAll(async () => {
//   const files = await storage.listObjects(prefix);

//   for (const file of files) {
//     if (file.Key) {
//       await storage.delete(file.Key);
//     }
//   }
// });

describe("infra/storage.ts", () => {
  test("upload()", async () => {
    const key = `${prefix}upload.txt`;
    const content = "Teste de upload de arquivo.";

    const uploadedFile = await storage.upload({
      Key: key,
      Body: Buffer.from(content),
      ContentType: "text/plain",
    });

    expect(uploadedFile).toHaveProperty("ETag");
    expect(uploadedFile.$metadata.httpStatusCode).toBe(200);

    const file = await storage.download(key);

    expect(Buffer.from(file).toString()).toBe(content);
  });

  test("download()", async () => {
    const key = `${prefix}download.txt`;
    const content = "Teste de download de arquivo.";

    await storage.upload({
      Key: key,
      Body: Buffer.from(content),
      ContentType: "text/plain",
    });

    const file = await storage.download(key);

    expect(file).toBeInstanceOf(Uint8Array);
    expect(Buffer.from(file).toString()).toBe(content);
  });

  test("delete()", async () => {
    const key = `${prefix}delete.txt`;

    await storage.upload({
      Key: key,
      Body: Buffer.from("Arquivo para exclusão."),
      ContentType: "text/plain",
    });

    expect(await storage.exists(key)).toBe(true);

    const deletedFile = await storage.delete(key);

    expect(deletedFile.$metadata.httpStatusCode).toBe(204);
    expect(await storage.exists(key)).toBe(false);
  });

  test("listObjects()", async () => {
    const listPrefix = `${prefix}list/`;

    await storage.upload({
      Key: `${listPrefix}file-1.txt`,
      Body: Buffer.from("Primeiro arquivo."),
      ContentType: "text/plain",
    });

    await storage.upload({
      Key: `${listPrefix}file-2.txt`,
      Body: Buffer.from("Segundo arquivo."),
      ContentType: "text/plain",
    });

    const files = await storage.listObjects(listPrefix);

    expect(files).toHaveLength(2);

    expect(files).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          Key: `${listPrefix}file-1.txt`,
        }),
        expect.objectContaining({
          Key: `${listPrefix}file-2.txt`,
        }),
      ]),
    );
  });

  test("listObjects() without matching files", async () => {
    const files = await storage.listObjects(`${prefix}nonexistent/`);

    expect(files).toEqual([]);
  });

  test("getInfoFile()", async () => {
    const key = `${prefix}info.txt`;
    const content = Buffer.from("Informações do arquivo.");

    await storage.upload({
      Key: key,
      Body: content,
      ContentType: "text/plain",
    });

    const fileInfo = await storage.getInfoFile(key);

    expect(fileInfo).toHaveProperty("ETag");
    expect(fileInfo).toHaveProperty("LastModified");
    expect(fileInfo.ContentLength).toBe(content.length);
    expect(fileInfo.ContentType).toBe("text/plain");
    expect(fileInfo.LastModified).toBeInstanceOf(Date);
  });

  test("exists() with an existing file", async () => {
    const key = `${prefix}exists.txt`;

    await storage.upload({
      Key: key,
      Body: Buffer.from("Arquivo existente."),
      ContentType: "text/plain",
    });

    const exists = await storage.exists(key);

    expect(exists).toBe(true);
  });

  test("exists() with a nonexistent file", async () => {
    const exists = await storage.exists(`${prefix}nonexistent.txt`);

    expect(exists).toBe(false);
  });

  test("getTempUrlDownload()", async () => {
    const key = `${prefix}signed-download.txt`;
    const content = "Download através de URL temporária.";

    await storage.upload({
      Key: key,
      Body: Buffer.from(content),
      ContentType: "text/plain",
    });

    const url = await storage.getTempUrlDownload(key, 300);

    const parsedUrl = new URL(url);

    expect(parsedUrl.searchParams.get("X-Amz-Signature")).toBeTruthy();

    expect(parsedUrl.searchParams.get("X-Amz-Expires")).toBe("300");

    const response = await fetch(url);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(content);
  });

  test("getTempUrlUpload()", async () => {
    const key = `${prefix}signed-upload.txt`;
    const content = "Upload através de URL temporária.";

    const url = await storage.getTempUrlUpload(
      {
        Key: key,
        ContentType: "text/plain",
      },
      300,
    );

    const parsedUrl = new URL(url);

    expect(parsedUrl.searchParams.get("X-Amz-Signature")).toBeTruthy();

    expect(parsedUrl.searchParams.get("X-Amz-Expires")).toBe("300");

    const response = await fetch(url, {
      method: "PUT",
      headers: {
        "Content-Type": "text/plain",
      },
      body: content,
    });

    expect(response.status).toBe(200);
    expect(await storage.exists(key)).toBe(true);

    const file = await storage.download(key);

    expect(Buffer.from(file).toString()).toBe(content);
  });

  test("upload() without key", async () => {
    const result = storage.upload({
      Key: "",
      Body: Buffer.from("Teste"),
    });

    await expect(result).rejects.toBeInstanceOf(ValidationError);

    await expect(result).rejects.toMatchObject({
      message: "Chave do arquivo não informada.",
    });
  });

  test("upload() without body", async () => {
    const result = storage.upload({
      Key: `${prefix}without-body.txt`,
      Body: undefined,
    });

    await expect(result).rejects.toBeInstanceOf(ValidationError);

    await expect(result).rejects.toMatchObject({
      message: "Conteúdo do arquivo não informado.",
    });
  });

  test("download() without key", async () => {
    const result = storage.download("");

    await expect(result).rejects.toBeInstanceOf(ValidationError);

    await expect(result).rejects.toMatchObject({
      message: "Chave do arquivo não informada.",
    });
  });

  test("download() with a nonexistent file", async () => {
    const result = storage.download(`${prefix}nonexistent.txt`);

    await expect(result).rejects.toBeInstanceOf(ServiceError);

    await expect(result).rejects.toMatchObject({
      message: "Erro no download do arquivo do Serviço de Armazenamento.",
    });
  });

  test("delete() without key", async () => {
    const result = storage.delete("");

    await expect(result).rejects.toBeInstanceOf(ValidationError);

    await expect(result).rejects.toMatchObject({
      message: "Chave do arquivo não informada.",
    });
  });

  test("delete() with a nonexistent file", async () => {
    const result = await storage.delete(`${prefix}nonexistent.txt`);

    expect(result.$metadata.httpStatusCode).toBe(204);
  });

  test("getInfoFile() without key", async () => {
    const result = storage.getInfoFile("");

    await expect(result).rejects.toBeInstanceOf(ValidationError);

    await expect(result).rejects.toMatchObject({
      message: "Chave do arquivo não informada.",
    });
  });

  test("getInfoFile() with a nonexistent file", async () => {
    const result = storage.getInfoFile(`${prefix}nonexistent.txt`);

    await expect(result).rejects.toBeInstanceOf(ServiceError);

    await expect(result).rejects.toMatchObject({
      message:
        "Erro ao obter informações do arquivo do Serviço de Armazenamento.",
    });
  });

  test("exists() without key", async () => {
    const result = storage.exists("");

    await expect(result).rejects.toBeInstanceOf(ValidationError);

    await expect(result).rejects.toMatchObject({
      message: "Chave do arquivo não informada.",
    });
  });

  test("getTempUrlDownload() without key", async () => {
    const result = storage.getTempUrlDownload("");

    await expect(result).rejects.toBeInstanceOf(ValidationError);

    await expect(result).rejects.toMatchObject({
      message: "Chave do arquivo não informada.",
    });
  });

  test("getTempUrlUpload() without key", async () => {
    const result = storage.getTempUrlUpload({
      Key: "",
    });

    await expect(result).rejects.toBeInstanceOf(ValidationError);

    await expect(result).rejects.toMatchObject({
      message: "Chave do arquivo não informada.",
    });
  });

  test.each([0, -1, 1.5, 604801, NaN, Infinity])(
    "getTempUrlDownload() with invalid expiration (%s)",
    async (expiresIn) => {
      const result = storage.getTempUrlDownload(`${prefix}file.txt`, expiresIn);

      await expect(result).rejects.toBeInstanceOf(ValidationError);

      await expect(result).rejects.toMatchObject({
        message: "Tempo de expiração inválido.",
      });
    },
  );

  test.each([0, -1, 1.5, 604801, NaN, Infinity])(
    "getTempUrlUpload() with invalid expiration (%s)",
    async (expiresIn) => {
      const result = storage.getTempUrlUpload(
        {
          Key: `${prefix}file.txt`,
        },
        expiresIn,
      );

      await expect(result).rejects.toBeInstanceOf(ValidationError);

      await expect(result).rejects.toMatchObject({
        message: "Tempo de expiração inválido.",
      });
    },
  );
});
