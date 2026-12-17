import type { SessionDevice } from "lib/session-device";

export interface Session {
  id: string;
  token: string;
  user_id: string;
  expires_at: Date;
  created_at: Date;
  updated_at: Date;
  client_info: SessionDevice | null;
  display_name: string | null;
  last_seen_at: Date | null;
}

export interface SessionCreationData {
  token: string;
  user_id: string;
  expires_at: Date;
}
