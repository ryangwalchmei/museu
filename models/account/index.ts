import database from "infra/database";
import { UnauthorizedError, ValidationError } from "infra/errors";
import session from "models/session";
import userModel from "models/user";
import type { User } from "models/user/types";
import {
  active,
  objectInput,
  transaction,
  lockAccount,
  recordChange,
} from "./shared";
import {
  featureCatalog,
  type FeatureCode,
} from "models/authorization/feature-catalog";

async function profile(token: string | undefined) {
  const current = await session.findOneValidByToken(token);
  const user = await userModel.findOneById(current.user_id);
  if (!active(user)) throw new UnauthorizedError();
  const role = user.role_id
    ? ((
        await database.query({
          text: "SELECT name FROM roles WHERE id=$1",
          values: [user.role_id],
        })
      ).rows[0]?.name ?? null)
    : null;
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    email_verified_at: user.email_verified_at,
    phone: user.phone,
    address: user.address,
    avatar_url: user.avatar_url,
    created_at: user.created_at,
    password_changed_at: user.password_changed_at,
    status: "active" as const,
    role,
    permissions: user.features.flatMap((code) => {
      const entry = featureCatalog[code as FeatureCode];
      return entry && entry.kind !== "system" ? [{ code, ...entry }] : [];
    }),
  };
}

async function updateProfile(token: string | undefined, input: unknown) {
  objectInput(input);
  const allowed = ["username", "phone", "address", "avatar_url"];
  if (
    !Object.keys(input).length ||
    Object.keys(input).some((key) => !allowed.includes(key))
  ) {
    throw new ValidationError({
      message: "Envie apenas nome de usuário, telefone, endereço e foto.",
    });
  }
  if (
    input.username !== undefined &&
    (typeof input.username !== "string" ||
      !/^[a-zA-Z0-9_]{1,30}$/.test(input.username.trim()))
  ) {
    throw new ValidationError({
      message:
        "Use de 1 a 30 letras, números ou sublinhados no nome de usuário.",
    });
  }
  for (const [key, max] of [
    ["phone", 30],
    ["address", 2000],
    ["avatar_url", 2048],
  ] as const) {
    const value = input[key];
    if (
      value !== undefined &&
      value !== null &&
      (typeof value !== "string" || value.length > max)
    ) {
      throw new ValidationError({ message: `O campo ${key} é inválido.` });
    }
  }
  if (typeof input.avatar_url === "string" && input.avatar_url.trim()) {
    let url: URL;
    try {
      url = new URL(input.avatar_url.trim());
    } catch {
      throw new ValidationError({
        message: "Informe uma URL HTTPS válida para a foto.",
      });
    }
    if (url.protocol !== "https:" || url.username || url.password) {
      throw new ValidationError({
        message: "Informe uma URL HTTPS válida para a foto.",
      });
    }
  }
  await transaction(async (client) => {
    const before = await lockAccount(client, token);
    const username =
      typeof input.username === "string"
        ? input.username.trim()
        : before.username;
    if (username.toLowerCase() !== before.username.toLowerCase()) {
      const duplicate = await client.query(
        "SELECT id FROM users WHERE lower(username)=lower($1) AND id<>$2",
        [username, before.id],
      );
      if (duplicate.rowCount)
        throw new ValidationError({
          message: "Este nome de usuário já está em uso.",
        });
    }
    const value = (key: "phone" | "address" | "avatar_url") =>
      input[key] === undefined
        ? before[key]
        : typeof input[key] === "string"
          ? input[key].trim()
          : null;
    const result = await client.query<User>(
      `UPDATE users SET username=$2, phone=$3, address=$4, avatar_url=$5,
       updated_at=clock_timestamp() WHERE id=$1 RETURNING *`,
      [
        before.id,
        username,
        value("phone") || null,
        value("address") ?? "",
        value("avatar_url") || null,
      ],
    );
    await recordChange(client, before, result.rows[0]);
  });
  return profile(token);
}

async function setAvatar(token: string | undefined, version: string | null) {
  if (version !== null && !/^[a-f0-9-]{36}$/.test(version))
    throw new ValidationError();
  return transaction(async (client) => {
    const before = await lockAccount(client, token);
    const result = await client.query<User>(
      "UPDATE users SET avatar_url=$2, updated_at=clock_timestamp() WHERE id=$1 RETURNING *",
      [before.id, version ? `/api/v1/account/avatar?version=${version}` : null],
    );
    await recordChange(client, before, result.rows[0]);
    return avatarStorageKey(before.id, before.avatar_url);
  });
}

function avatarStorageKey(userId: string, url: string | null) {
  const match = /^\/api\/v1\/account\/avatar\?version=([a-f0-9-]{36})$/.exec(
    url ?? "",
  );
  return match ? `avatars/${userId}/${match[1]}.webp` : null;
}

const account = { profile, updateProfile, setAvatar, avatarStorageKey };

export default account;
