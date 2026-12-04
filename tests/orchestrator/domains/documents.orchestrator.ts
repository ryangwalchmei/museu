import storage from "infra/storage";
import document, { type CreateDocumentInput } from "models/core/document";
import { createHash, randomUUID } from "node:crypto";

function getTestDocumentBuffer() {
  return Buffer.from(
    "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n",
  );
}

async function createDocument(props: Partial<CreateDocumentInput> = {}) {
  return document.create({
    title: "Termo de doação",
    document_type: "donation",
    ...props,
  });
}

async function createDocumentWithFile(
  props: Partial<CreateDocumentInput> = {},
) {
  const buffer = getTestDocumentBuffer();
  const storageKey = `documents/${randomUUID()}.pdf`;
  await storage.upload({
    Key: storageKey,
    Body: buffer,
    ContentType: "application/pdf",
  });
  try {
    return await createDocument({
      ...props,
      storage_key: storageKey,
      mime_type: "application/pdf",
      size_bytes: buffer.length,
      checksum_sha256: createHash("sha256").update(buffer).digest("hex"),
    });
  } catch (error) {
    await storage.delete(storageKey).catch(console.error);
    throw error;
  }
}

function createDocumentFormData(
  metadata: Record<string, string> = {},
  includeFile = true,
) {
  const formData = new FormData();
  formData.set("title", "Termo de doação");
  formData.set("document_type", "donation");
  for (const [name, value] of Object.entries(metadata))
    formData.set(name, value);
  if (includeFile)
    formData.append(
      "file",
      new Blob([new Uint8Array(getTestDocumentBuffer())], {
        type: "application/pdf",
      }),
      "termo.pdf",
    );
  return formData;
}

async function deleteDocumentStorageObjects() {
  const objects = await storage.listObjects("documents/");
  for (const object of objects)
    if (object.Key) await storage.delete(object.Key);
}

const orchestrator = {
  createDocument,
  createDocumentWithFile,
  createDocumentFormData,
  getTestDocumentBuffer,
  deleteDocumentStorageObjects,
};

export default orchestrator;
