import { HttpError } from "../../../core/http/error-handler.js";
import type {
  AdminRepository,
  AdminUserList,
  AdminUserDetails,
  AdminUsersQuery,
  AdminOverview,
} from "../domain/interfaces.js";

export class AdminService {
  constructor(private readonly repository: AdminRepository) {}

  getOverview(): Promise<AdminOverview> {
    return this.repository.getOverview();
  }

  listUsers(query: AdminUsersQuery): Promise<AdminUserList> {
    return this.repository.listUsers(query);
  }

  async getUserDetails(userId: string): Promise<AdminUserDetails> {
    const details = await this.repository.findUserDetails(userId);
    if (!details) {
      throw new HttpError(404, "User not found");
    }

    return details;
  }
}
