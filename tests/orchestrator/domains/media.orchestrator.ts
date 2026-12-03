import { createHash, randomUUID } from "node:crypto";

import storage from "infra/storage";
import media, { CreateMediaInput } from "models/core/media";

const testImageBuffer = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=",
  "base64",
);

type CreateTestMediaInput = Partial<
  Pick<
    CreateMediaInput,
    | "original_filename"
    | "creator_agent_id"
    | "captured_at"
    | "credit_line"
    | "rights_statement"
    | "license_uri"
    | "publication_allowed"
  >
>;

function getTestImageBuffer() {
  return Buffer.from(testImageBuffer);
}

async function createMedia(props: CreateTestMediaInput = {}) {
  const buffer = getTestImageBuffer();
  const storageKey = `tests/media/${randomUUID()}.png`;

  await storage.upload({
    Key: storageKey,
    Body: buffer,
    ContentType: "image/png",
  });

  try {
    return await media.create({
      original_filename: "fotografia.png",
      publication_allowed: false,
      ...props,
      storage_key: storageKey,
      media_type: "image",
      mime_type: "image/png",
      size_bytes: buffer.length,
      checksum_sha256: createHash("sha256").update(buffer).digest("hex"),
      width_px: 1,
      height_px: 1,
    });
  } catch (error) {
    await storage.delete(storageKey).catch(console.error);

    throw error;
  }
}

function createMediaFormData(
  metadata: Record<string, string> = {},
  includeFile = true,
) {
  const formData = new FormData();

  if (includeFile) {
    formData.append(
      "file",
      new Blob([new Uint8Array(getTestImageBuffer())], {
        type: "image/png",
      }),
      "fotografia.png",
    );
  }

  for (const [key, value] of Object.entries(metadata)) {
    formData.append(key, value);
  }

  return formData;
}

async function deleteAllStorageObjects() {
  const files = await storage.listObjects();

  for (const file of files) {
    if (file.Key) {
      await storage.delete(file.Key);
    }
  }
}

const orchestrator = {
  getTestImageBuffer,
  createMedia,
  createMediaFormData,
  deleteAllStorageObjects,
};

export default orchestrator;
