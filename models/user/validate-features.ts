import { ValidationError } from "infra/errors";
import availableFeatures from "models/authorization/user-features";

export default function validateFeatures(value: unknown): string[] {
  if (
    !Array.isArray(value) ||
    value.some((feature) => typeof feature !== "string")
  ) {
    throw new ValidationError({
      message: "As features devem ser uma lista de textos.",
      action: "Envie uma lista com as features disponíveis no sistema.",
    });
  }
  const unknown = value.filter((feature) => !availableFeatures.has(feature));
  if (unknown.length) {
    throw new ValidationError({
      message: `Features inválidas: ${unknown.join(", ")}.`,
      action: "Utilize apenas as features disponíveis no sistema.",
    });
  }
  return [...new Set(value)];
}
