import type { Session } from "./entities.js";

export interface AuthRepository {
  createSession(session: Session): Promise<Session>;
}