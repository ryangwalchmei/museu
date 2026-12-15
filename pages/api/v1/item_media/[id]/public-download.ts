import type { NextApiRequest, NextApiResponse } from "next";
import { createRouter } from "next-connect";
import controller from "infra/controller";
import { itemLinkViewer } from "lib/item-link-viewer";
import { publicItemMediaDownload } from "lib/public-item-media";

const router = createRouter<NextApiRequest, NextApiResponse>();

router.use((_request, response, next) => {
  response.setHeader("Cache-Control", "private, no-store, max-age=0");
  response.setHeader("X-Robots-Tag", "noindex, nofollow");
  return next();
});

router.get(async (request, response) => {
  const { viewer } = await itemLinkViewer(request.cookies, response);
  const url = await publicItemMediaDownload(request.query.id as string, viewer);
  response.redirect(307, url);
});

export default router.handler(controller.errorHandlers);
