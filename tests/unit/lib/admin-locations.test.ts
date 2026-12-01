import { describe, expect, test } from "@jest/globals";
import {
  canAccessAdmin,
  canAccessAdminFeature,
  type LocationRecord,
} from "lib/admin/types";
import { isLocationRecord } from "lib/admin/client";
import {
  getLocationParentOptions,
  locationTypeLabels,
} from "lib/admin/locations";
import { LOCATION_TYPES } from "models/core/location";

const item = (
  id: string,
  parent_id: string | null = null,
  active = true,
): LocationRecord => ({
  id,
  parent_id,
  code: id.toUpperCase(),
  name: id,
  description: null,
  location_type: "room",
  address: null,
  access_notes: null,
  is_active: active,
  created_at: "2026-12-01T12:00:00.000Z",
  updated_at: "2026-12-01T12:00:00.000Z",
});

describe("Location administration", () => {
  test("uses the API's delete permission and requires read plus management access", () => {
    expect(canAccessAdmin(["read:locations"])).toBe(false);
    expect(canAccessAdmin(["delete:locations"])).toBe(false);
    const features = ["read:locations", "delete:locations"];
    expect(canAccessAdmin(features)).toBe(true);
    expect(canAccessAdminFeature(features, "read:locations")).toBe(true);
    expect(canAccessAdminFeature(features, "delete:locations")).toBe(true);
    expect(canAccessAdminFeature(features, "create:locations")).toBe(false);
    expect(canAccessAdminFeature(features, "update:locations")).toBe(false);
    expect(canAccessAdminFeature(features, "read:categories")).toBe(false);
    expect(canAccessAdminFeature(features, "read:collections")).toBe(false);
    expect(canAccessAdminFeature(features, "read:user:others")).toBe(false);
  });
  test("excludes descendants and inactive locations from parent selection", () => {
    const locations = [
      item("building"),
      item("room", "building"),
      item("shelf", "room"),
      item("inactive", null, false),
    ];
    expect(
      getLocationParentOptions(locations, "room").map((item) => item.id),
    ).toEqual(["building"]);
    expect(getLocationParentOptions(locations, "building")).toEqual([]);
  });
  test("labels exactly the supported API types", () => {
    expect(Object.keys(locationTypeLabels).sort()).toEqual(
      [...LOCATION_TYPES].sort(),
    );
  });
  test("rejects missing or invalid location fields and accepts empty optional fields", () => {
    expect(isLocationRecord(item("room"))).toBe(true);
    expect(
      isLocationRecord({ ...item("room"), location_type: "unsupported" }),
    ).toBe(false);
    expect(isLocationRecord({ ...item("room"), address: undefined })).toBe(
      false,
    );
    expect(isLocationRecord({ ...item("room"), access_notes: 123 })).toBe(
      false,
    );
    expect(isLocationRecord(null)).toBe(false);
  });
});
