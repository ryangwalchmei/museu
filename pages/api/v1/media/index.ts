import auditContext from "infra/controller/audit";
import controller from "infra/controller";
import type { RequestWithContext } from "infra/controller/types";
import { ForbiddenError } from "infra/errors";
import authorization from "models/authorization";
import media from "models/core/media";
import mediaService from "models/core/media/service";
import upload from "models/core/media/upload";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const config = { api: { bodyParser: false } };

const router = createRouter<RequestWithContext, NextApiResponse>();
router.use(controller.injectAnonymousOrUser);
router.get(getHandler);
router.post(controller.canRequest("create:media"), postHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");
  const user = request.context.user;

  const canReadAll = authorization.can(user, "read:media");
  const feature = canReadAll ? "read:media" : "read:media:public";

  if (!authorization.can(user, feature)) {
    throw new ForbiddenError({
      message: "Você não possui permissão para executar essa ação",
      action: `Verifique se seu usuário possui a feature "${feature}".`,
    });
  }

  const secureInputValues = authorization.filterInput(
    user,
    feature,
    request.query,
  );

  const found = await media.listAll({
    ...secureInputValues,
    ...(!canReadAll && {
      publication_allowed: true,
    }),
  });

  const secureOutputValues = authorization.filterOutput(user, feature, found);

  return response.status(200).json(secureOutputValues);
}

async function postHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user;
  const uploadDir = await mkdtemp(join(tmpdir(), "museu-media-"));

  try {
    const { fields, files } = await upload.parse(request, {
      uploadDir,
    });

    const file = upload.getSingleFile(files);
    const inputValues = upload.normalizeFields(fields);

    const secureInputValues = authorization.filterInput(
      user,
      "create:media",
      inputValues,
    );

    const newMedia = await mediaService.create(
      file,
      secureInputValues,
      auditContext(request, response),
    );

    const secureOutputValues = authorization.filterOutput(
      user,
      "read:media",
      newMedia,
    );

    return response.status(201).json(secureOutputValues);
  } finally {
    await rm(uploadDir, {
      recursive: true,
      force: true,
    }).catch(console.error);
  }
}
