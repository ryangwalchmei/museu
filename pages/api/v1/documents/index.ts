import auditContext from "infra/controller/audit";
import controller from "infra/controller";
import type { RequestWithContext } from "infra/controller/types";
import { ForbiddenError, ValidationError } from "infra/errors";
import authorization from "models/authorization";
import document, { type AccessLevel } from "models/core/document";
import documentService from "models/core/document/service";
import upload from "models/core/document/upload";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const config = { api: { bodyParser: false } };

const router = createRouter<RequestWithContext, NextApiResponse>();
router.use(controller.injectAnonymousOrUser);
router.get(getHandler);
router.post(controller.canRequest("create:documents"), postHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");
  const user = request.context.user;

  const canReadAll = authorization.can(user, "read:documents");
  const feature = canReadAll ? "read:documents" : "read:documents:public";

  if (!authorization.can(user, feature)) {
    throw new ForbiddenError({
      message: "Você não possui permissão para executar essa ação",
      action: `Verifique se seu usuário possui a feature "${feature}".`,
    });
  }

  const { search, document_type, access_level } = request.query;
  if (
    access_level !== undefined &&
    !["internal", "restricted", "public"].includes(access_level as string)
  ) {
    throw new ValidationError({
      message: "Nível de acesso inválido.",
      action: "Informe internal, restricted ou public.",
    });
  }
  const found = await document.listAll({
    search: search as string | undefined,
    document_type: document_type as string | undefined,
    access_level: canReadAll
      ? (access_level as AccessLevel | undefined)
      : "public",
  });

  const secureOutputValues = authorization.filterOutput(user, feature, found);

  return response.status(200).json(secureOutputValues);
}

async function postHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user;
  const contentType = request.headers["content-type"]
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  if (contentType === "application/json") {
    const input = await upload.parseJson(request);
    const secureInputValues = authorization.filterInput(
      user,
      "create:documents",
      input,
    );
    const created = await document.create(
      secureInputValues,
      auditContext(request, response),
    );
    return response
      .status(201)
      .json(authorization.filterOutput(user, "create:documents", created));
  }
  if (contentType !== "multipart/form-data") {
    throw new ValidationError({
      message: "Formato de requisição inválido.",
      action: "Envie application/json ou multipart/form-data.",
    });
  }
  const uploadDir = await mkdtemp(join(tmpdir(), "museu-document-"));

  try {
    const { fields, files } = await upload.parse(request, {
      uploadDir,
    });

    const file = Object.keys(files).length
      ? upload.getSingleFile(files)
      : undefined;
    const inputValues = upload.normalizeFields(fields);

    const secureInputValues = authorization.filterInput(
      user,
      "create:documents",
      inputValues,
    );

    const newDocument = file
      ? await documentService.create(
          file,
          secureInputValues,
          auditContext(request, response),
        )
      : await document.create(
          secureInputValues,
          auditContext(request, response),
        );

    const secureOutputValues = authorization.filterOutput(
      user,
      "read:documents",
      newDocument,
    );

    return response.status(201).json(secureOutputValues);
  } finally {
    await rm(uploadDir, {
      recursive: true,
      force: true,
    }).catch(console.error);
  }
}
