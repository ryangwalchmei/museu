import { describe, expect, test } from "@jest/globals";
import { loginReturnPath } from "lib/login-return";

const path = "/q/item/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("Login return destination", () => {
  test("returns to the private account page", () => {
    expect(loginReturnPath("/conta")).toBe("/conta");
    expect(loginReturnPath("/conta?retorno=https://example.com")).toBe("/");
    expect(loginReturnPath("//conta")).toBe("/");
  });
  test("returns to the permanent item link", () => {
    expect(loginReturnPath(path)).toBe(path);
    expect(loginReturnPath(path.toUpperCase())).toBe(path);
  });

  test.each([
    undefined,
    null,
    [path],
    "https://example.com",
    "//example.com",
    "javascript:alert(1)",
    "/\\example.com",
    "/admin/usuarios",
    "/q/item/invalid",
    `${path}/../..`,
    `${path}?retorno=https://example.com`,
    `${path}#fragment`,
    `${path}\n`,
    `%2Fq%2Fitem%2F${path.split("/").at(-1)}`,
  ])("rejects an unsupported destination: %s", (value) => {
    expect(loginReturnPath(value)).toBe("/");
  });
});
