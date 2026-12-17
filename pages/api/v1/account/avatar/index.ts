import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";
import formidable, { multipart } from "formidable";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import controller from "infra/controller";
import { accountUploadRequest } from "infra/controller/account";
import type { RequestWithContext } from "infra/controller/types";
import { ForbiddenError, NotFoundError, ValidationError } from "infra/errors";
import storage from "infra/storage";
import account from "models/account";
import user from "models/user";
import authorization from "models/authorization";

export const config = { api: { bodyParser: false } };

export default createRouter<RequestWithContext, NextApiResponse>()
  .use(accountUploadRequest)
  .use(controller.injectAnonymousOrUser)
  .use(controller.canRequest("read:session"))
  .get(async (req, res) => {
    let profile = await account.profile(req.cookies.session_id);
    const targetId = req.query.user_id;
    if (targetId !== undefined && targetId !== profile.id) {
      if (
        !authorization.can(req.context.user, "read:user") ||
        !authorization.can(req.context.user, "read:user:others")
      ) {
        throw new ForbiddenError({
          message: "Você não possui permissão para ver esta foto.",
        });
      }
      if (
        typeof targetId !== "string" ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
          targetId,
        )
      ) {
        throw new ValidationError({ message: "Usuário inválido." });
      }
      const target = await user.findOneById(targetId);
      profile = { ...profile, id: target.id, avatar_url: target.avatar_url };
    }
    const key = account.avatarStorageKey(profile.id, profile.avatar_url);
    if (!key) throw new NotFoundError({ message: "Foto não encontrada." });
    res.setHeader("Content-Type", "image/webp");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.status(200).send(Buffer.from(await storage.download(key)));
  })
  .post(async (req, res) => {
    if (
      !/^multipart\/form-data(?:\s*;|$)/i.test(
        req.headers["content-type"] ?? "",
      )
    ) {
      throw new ValidationError({ message: "Envie uma imagem no campo file." });
    }
    const profile = await account.profile(req.cookies.session_id);
    const uploadDir = await mkdtemp(join(tmpdir(), "museu-avatar-"));
    try {
      const form = formidable({
        uploadDir,
        enabledPlugins: [multipart],
        maxFiles: 1,
        maxFileSize: 5 * 1024 * 1024,
        maxTotalFileSize: 5 * 1024 * 1024,
        maxFields: 1,
        maxFieldsSize: 1024,
        allowEmptyFiles: false,
      });
      const [, files] = await form.parse(req).catch(() => {
        throw new ValidationError({
          message: "Envie uma única imagem de até 5 MiB.",
        });
      });
      if (Object.keys(files).length !== 1 || files.file?.length !== 1) {
        throw new ValidationError({
          message: "Envie uma única imagem no campo file.",
        });
      }
      let buffer: Buffer;
      try {
        const image = sharp(files.file[0].filepath, {
          limitInputPixels: 25000000,
        });
        const metadata = await image.metadata();
        if (!["jpeg", "png", "webp"].includes(metadata.format ?? ""))
          throw new Error();
        buffer = await image
          .rotate()
          .resize(512, 512, { fit: "cover" })
          .webp({ quality: 85 })
          .toBuffer();
      } catch {
        throw new ValidationError({
          message:
            "Use uma imagem JPG, PNG ou WebP válida de até 25 megapixels.",
        });
      }
      const version = randomUUID();
      const key = `avatars/${profile.id}/${version}.webp`;
      await storage.upload({
        Key: key,
        Body: buffer,
        ContentType: "image/webp",
      });
      let previousKey: string | null;
      try {
        previousKey = await account.setAvatar(req.cookies.session_id, version);
      } catch (error) {
        await removeObject(key);
        throw error;
      }
      if (previousKey) await removeObject(previousKey);
      return res
        .status(200)
        .json(await account.profile(req.cookies.session_id));
    } finally {
      await rm(uploadDir, {
        recursive: true,
        force: true,
        maxRetries: 3,
      }).catch(() => {
        console.error("Falha ao remover foto temporária.");
      });
    }
  })
  .delete(async (req, res) => {
    const previousKey = await account.setAvatar(req.cookies.session_id, null);
    if (previousKey) await removeObject(previousKey);
    return res.status(200).json(await account.profile(req.cookies.session_id));
  })
  .handler(controller.errorHandlers);

async function removeObject(key: string) {
  await storage
    .delete(key)
    .catch(() =>
      console.error("Falha ao remover foto substituída do armazenamento."),
    );
}
