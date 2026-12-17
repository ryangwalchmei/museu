import { useState } from "react";

export default function ProfileAvatar({
  username,
  avatarUrl,
  userId,
}: {
  username: string;
  avatarUrl?: string | null;
  userId?: string;
}) {
  const [broken, setBroken] = useState<string | null>(null);
  const source =
    avatarUrl?.startsWith("/api/v1/account/avatar?") && userId
      ? `${avatarUrl}&user_id=${encodeURIComponent(userId)}`
      : avatarUrl;
  if (!source || broken === source)
    return <>{username.slice(0, 2).toUpperCase()}</>;
  // Private photos must be requested by the authenticated browser.
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={source}
      alt=""
      onError={() => setBroken(source)}
      style={{
        width: "100%",
        height: "100%",
        objectFit: "cover",
        borderRadius: "inherit",
        display: "block",
      }}
    />
  );
}
