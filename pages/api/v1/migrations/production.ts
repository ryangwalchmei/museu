import type { NextApiRequest, NextApiResponse } from "next";
import { createRouter } from "next-connect";
import { timingSafeEqual } from "node:crypto";
import controller from "infra/controller";
import { ConflictError, ForbiddenError } from "infra/errors";
import migrator from "models/migrator";

export const config = { maxDuration: 60 };

// No session/database lookup: this route must also work before the first migration.
export async function migrateProduction(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  res.setHeader("Cache-Control", "private, no-store");
  const secret = process.env.PRODUCTION_MIGRATIONS_TOKEN;
  const provided = Buffer.from(req.headers.authorization ?? "");
  const expected = Buffer.from(`Bearer ${secret ?? ""}`);
  if (
    process.env.VERCEL_ENV !== "production" ||
    process.env.VERCEL_GIT_COMMIT_REF !== "main" ||
    !secret ||
    secret.length < 32 ||
    provided.length !== expected.length ||
    !timingSafeEqual(provided, expected)
  ) {
    throw new ForbiddenError({
      message: "Automação de produção não autorizada.",
    });
  }
  const sha = process.env.VERCEL_GIT_COMMIT_SHA;
  if (!sha || req.body?.sha !== sha) {
    throw new ConflictError({
      message: "O commit solicitado não corresponde a este deploy.",
    });
  }
  const migrations = await migrator.runPendingMigrations();
  return res.status(200).json({ ok: true, sha, applied: migrations.length });
}

export default createRouter<NextApiRequest, NextApiResponse>()
  .post(migrateProduction)
  .handler(controller.errorHandlers);
