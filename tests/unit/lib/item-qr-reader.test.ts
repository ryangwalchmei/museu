import { describe, expect, test } from "@jest/globals";
import { cameraErrorMessage, itemQrDestination } from "lib/item-qr-reader";

const origin = "https://museu.gwalchmei.com.br";
const path = "/q/item/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("Item QR reader", () => {
  test("opens only the internal route from a valid same-origin label", () => {
    expect(itemQrDestination(`${origin}${path}`, origin)).toBe(path);
    expect(
      itemQrDestination(
        `http://localhost:3000${path}`,
        "http://localhost:3000",
      ),
    ).toBe(path);
  });

  test.each([
    "not a URL",
    path,
    `//museu.gwalchmei.com.br${path}`,
    `https://example.com${path}`,
    `https://museu.gwalchmei.com.br.example.com${path}`,
    `https://museu.gwalchmei.com.br@example.com${path}`,
    `https://user:password@museu.gwalchmei.com.br${path}`,
    `http://museu.gwalchmei.com.br${path}`,
    `javascript:alert(1)`,
    `${origin}/admin/usuarios`,
    `${origin}/q/item/invalid`,
    `${origin}${path}?retorno=https://example.com`,
    `${origin}${path}#fragment`,
    `${origin}/other/..${path}`,
    `${origin}/q/%69tem/${path.split("/").at(-1)}`,
    `${origin}${path}\n`,
    ` ${origin}${path}`,
    `${origin}:443${path}`,
    `${origin}${path}/`,
  ])("rejects an unrecognized or manipulated QR payload: %s", (value) => {
    expect(itemQrDestination(value, origin)).toBeNull();
  });

  test("explains denied camera permission", () => {
    expect(
      cameraErrorMessage(
        new DOMException("Permission denied", "NotAllowedError"),
      ),
    ).toBe(
      "O acesso à câmera foi negado. Permita o uso da câmera nas configurações do navegador e tente novamente, ou busque pelo código de registro.",
    );
  });

  test("explains missing cameras even when the scanner returns a string", () => {
    expect(cameraErrorMessage("Camera not found.")).toBe(
      "Nenhuma câmera foi encontrada. Conecte uma câmera ou busque pelo código de registro.",
    );
  });

  test("explains a camera occupied by another application", () => {
    expect(
      cameraErrorMessage(
        new DOMException("Could not start video source", "NotReadableError"),
      ),
    ).toBe(
      "Não foi possível iniciar a câmera. Feche outros aplicativos que possam estar usando a câmera e tente novamente.",
    );
  });
});
