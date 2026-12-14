import { describe, expect, test } from "@jest/globals";
import { featureCatalog } from "models/authorization/feature-catalog";
import availableFeatures from "models/authorization/user-features";
import authorization from "models/authorization";
import validateFeatures from "models/user/validate-features";

describe("Feature catalog", () => {
  test("Every accepted feature has a name, description, module and classification", () => {
    for (const code of availableFeatures) {
      const entry = featureCatalog[code as keyof typeof featureCatalog];
      expect(entry).toBeDefined();
      expect(entry.name.trim().length).toBeGreaterThan(0);
      expect(entry.description.trim().length).toBeGreaterThan(0);
      expect(entry.module.trim().length).toBeGreaterThan(0);
      expect(["permission", "technical", "system"]).toContain(entry.kind);
    }
    expect(validateFeatures([...availableFeatures])).toEqual([
      ...availableFeatures,
    ]);
    expect(() => validateFeatures(["unknown:feature"])).toThrow();
  });

  test("Keeps account state and internal session filtering separate from role permissions", () => {
    expect(featureCatalog.banned.kind).toBe("system");
    expect(featureCatalog["read:activation_token"].kind).toBe("system");
    expect(featureCatalog["read:user:self"].kind).toBe("system");
    expect(featureCatalog["ban:user"].kind).toBe("permission");
    expect(featureCatalog["unban:user"].kind).toBe("permission");
  });

  test("Identifies technical maintenance permissions for the future role policy", () => {
    for (const code of [
      "dev",
      "read:status:all",
      "read:migrations",
      "create:migrations",
    ] as const) {
      expect(featureCatalog[code].kind).toBe("technical");
    }
  });

  test("Metadata does not change authorization, imply permissions or bypass a ban", () => {
    expect(authorization.can({ features: ["dev"] }, "read:documents")).toBe(
      false,
    );
    expect(
      authorization.can(
        { features: ["read:documents:public"] },
        "read:documents",
      ),
    ).toBe(false);
    expect(
      authorization.can({ features: ["read:documents"] }, "read:documents"),
    ).toBe(true);
    expect(
      authorization.can(
        { features: ["banned", "dev", "read:documents"] },
        "read:documents",
      ),
    ).toBe(false);
  });
});
