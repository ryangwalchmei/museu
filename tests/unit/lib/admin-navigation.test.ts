import { describe, expect, test } from "@jest/globals";
import {
  adminReturnPath,
  adminContextReturn,
  withAdminReturn,
  savedAdminPath,
} from "lib/admin/navigation";

describe("Admin workflow navigation", () => {
  test.each([
    "https://evil.test/admin/pecas",
    "//evil.test/admin/pecas",
    "/admin/pecas/../../auth/login",
    "/admin/pecas-fake",
    "/admin/pecas\\other",
    ["/admin/pecas"],
  ])("Rejects unsafe or unrelated return destinations: %s", (value) => {
    expect(adminReturnPath(value, "/admin/pecas")).toBe("/admin/pecas");
  });
  test("Keeps filters and opens the saved record", () => {
    expect(
      savedAdminPath(
        "/admin/entradas",
        "id1",
        "/admin/entradas?status=draft&pagina=2",
        "atualizado",
      ),
    ).toBe("/admin/entradas?status=draft&pagina=2&consulta=id1&atualizado=id1");
  });
  test("Preserves item tab and safely encodes the originating consultation", () => {
    const target = withAdminReturn(
      "/admin/pecas/item1#vinculos",
      "/admin/emprestimos?consulta=loan1&status=active",
    );
    const url = new URL(target, "https://admin.invalid");
    expect(url.hash).toBe("#vinculos");
    expect(
      adminContextReturn(url.searchParams.get("retorno"), "/admin/pecas"),
    ).toBe("/admin/emprestimos?consulta=loan1&status=active");
  });
  test("Rejects returning to unrelated admin pages", () => {
    expect(adminContextReturn("/admin/usuarios", "/admin/pecas")).toBe(
      "/admin/pecas",
    );
  });
});
