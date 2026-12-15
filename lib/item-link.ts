import webserver from "infra/webserver";

export function itemLink(id: string) {
  return new URL(`/q/item/${id}`, webserver.origin).href;
}
