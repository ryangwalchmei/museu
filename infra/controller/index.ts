import * as cookie from "cookie";
import {
  ConflictError,
  ForbiddenError,
  InternalServerError,
  MethodNotAllowedError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "infra/errors";
import authorization from "models/authorization";
import session from "models/session";
import user from "models/user";
import type { NextApiRequest, NextApiResponse } from "next";
import type { ServerResponse } from "node:http";
import { RequestWithContext } from "./types";

function onNoMatchHandler(
  _request: NextApiRequest,
  response: NextApiResponse,
): void {
  const publicErrorObject = new MethodNotAllowedError();

  return response.status(publicErrorObject.statusCode).json(publicErrorObject);
}

function onErrorHandler(
  error: unknown,
  _request: NextApiRequest,
  response: NextApiResponse,
): void {
  if (
    error instanceof ValidationError ||
    error instanceof NotFoundError ||
    error instanceof ForbiddenError ||
    error instanceof ConflictError
  ) {
    return response.status(error.statusCode).json(error);
  }

  if (error instanceof UnauthorizedError) {
    clearSessionCookie(response);
    return response.status(error.statusCode).json(error);
  }

  const publicErrorObject = new InternalServerError({
    cause: error,
  });

  console.error(publicErrorObject);

  response.status(publicErrorObject.statusCode).json(publicErrorObject);
}

function setSessionCookie(sessionToken: string, response: NextApiResponse) {
  return response.setHeader(
    "Set-Cookie",
    cookie.stringifySetCookie({
      name: "session_id",
      value: sessionToken,
      path: "/",
      maxAge: session.EXPIRATION_IN_MILLISECONDS / 1000,
      secure: process.env.NODE_ENV === "production",
      httpOnly: true,
    }),
  );
}

function clearSessionCookie(response: ServerResponse) {
  const setCookie = cookie.stringifySetCookie({
    name: "session_id",
    value: "invalid",
    path: "/",
    maxAge: -1,
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    sameSite: "lax",
  });

  return response.setHeader("Set-Cookie", setCookie);
}

async function injectAnonymousOrUser(
  request: RequestWithContext,
  response: NextApiResponse,
  next: () => void,
) {
  if (request.cookies?.session_id) {
    await injectAuthenticatedUser(request);
    return next();
  }

  await injectAnonymousUser(request);
  return next();

  async function injectAuthenticatedUser(request: RequestWithContext) {
    const sessionToken = request.cookies.session_id;
    const sessionObject = await session.findOneValidByToken(sessionToken);
    const userObject = await user.findOneById(sessionObject.user_id);

    if (userObject.banned_at || userObject.features.includes("banned")) {
      throw new UnauthorizedError({
        message: "Usuário não possui sessão ativa.",
        action: "Verifique se este usuário está logado e tente novamente.",
      });
    }

    request.context = {
      ...request.context,
      user: userObject,
    };
    if (userObject.features.includes("read:session"))
      await session.touch(sessionObject.id);
  }

  async function injectAnonymousUser(request: RequestWithContext) {
    const anonymousUserObject = {
      features: [
        "read:activation_token",
        "create:session",
        "read:collections",
        "read:categories:public",
        "read:materials:public",
      ],
    };

    request.context = {
      ...request.context,
      user: anonymousUserObject,
    };
  }
}

function canRequest(feature: string) {
  return function canRequestMiddleware(
    request: RequestWithContext,
    response: NextApiResponse,
    next: () => void,
  ) {
    const userTryingToRequest = request.context.user;

    if (authorization.can(userTryingToRequest, feature)) {
      return next();
    }

    throw new ForbiddenError({
      message: "Você não possui permissão para executar essa ação",
      action: `Verifique se seu usuário possui a feature "${feature}".`,
    });
  };
}

const controller = {
  errorHandlers: {
    onNoMatch: onNoMatchHandler,
    onError: onErrorHandler,
  },
  setSessionCookie,
  clearSessionCookie,
  injectAnonymousOrUser,
  canRequest,
};

export default controller;
