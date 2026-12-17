import type { NextApiResponse } from "next";
import type { RequestWithContext } from "./types";
import { ForbiddenError, ValidationError } from "infra/errors";

export default function accountRequest(
  request: RequestWithContext,
  response: NextApiResponse,
  next: () => void,
) {
  return protectAccountRequest(request, response, next, true);
}

export function accountUploadRequest(
  request: RequestWithContext,
  response: NextApiResponse,
  next: () => void,
) {
  return protectAccountRequest(request, response, next, false);
}

function protectAccountRequest(
  request: RequestWithContext,
  response: NextApiResponse,
  next: () => void,
  json: boolean,
) {
  response.setHeader("Cache-Control", "private, no-store, max-age=0");
  if (request.method !== "GET" && request.method !== "HEAD") {
    if (request.headers["sec-fetch-site"] === "cross-site") {
      throw new ForbiddenError({
        message: "Faça esta operação pelo site do Museu Flora.",
      });
    }
    if (request.headers.origin) {
      let origin: URL;
      try {
        origin = new URL(request.headers.origin);
      } catch {
        throw new ForbiddenError();
      }
      if (origin.host !== request.headers.host) throw new ForbiddenError();
    }
    if (
      json &&
      ["POST", "PATCH"].includes(request.method ?? "") &&
      !/^application\/json(?:\s*;|$)/i.test(
        request.headers["content-type"] ?? "",
      )
    ) {
      throw new ValidationError({ message: "Envie os dados no formato JSON." });
    }
  }
  return next();
}
