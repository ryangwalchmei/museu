import { describe, expect, test } from "@jest/globals";
import { adminErrorMessage } from "lib/admin/error-message";

describe("Human-readable procedure errors", () => {
  test("Explains the field and allowed states in Portuguese", () => {
    expect(
      adminErrorMessage(
        "O campo loan_id é inválido.",
        "Selecione um empréstimo não invalidado no estado: draft, active.",
      ),
    ).toBe(
      "Confira o campo “Empréstimo”. Selecione um empréstimo não invalidado na situação: rascunho, ativo.",
    );
  });
  test("Preserves unknown messages and literal user content", () => {
    expect(
      adminErrorMessage("Texto planned do usuário", "Confira a justificativa."),
    ).toBe("Texto planned do usuário Confira a justificativa.");
  });
});
