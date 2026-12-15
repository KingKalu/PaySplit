import { HttpError } from "../../../core/http/error-handler.js";
import type {
  AdminRepository,
  AdminUserList,
  AdminUserDetails,
  AdminUsersQuery,
  AdminUserTransactionList,
  AdminUserTransactionsQuery,
  AdminOverview,
  AdminSalaryPaymentList,
  AdminSalaryPaymentQuery,
  AdminSplitExecutionDetail,
  AdminProfile,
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

  listUserTransactions(
    userId: string,
    query: AdminUserTransactionsQuery,
  ): Promise<AdminUserTransactionList> {
    return this.repository.listUserTransactions(userId, query);
  }

  listSalaryPayments(
    query: AdminSalaryPaymentQuery,
  ): Promise<AdminSalaryPaymentList> {
    return this.repository.listSalaryPayments(query);
  }

  async getSplitExecution(
    userId: string,
    executionId: string,
  ): Promise<AdminSplitExecutionDetail> {
    const execution = await this.repository.findSplitExecution(
      userId,
      executionId,
    );
    if (!execution) {
      throw new HttpError(404, "Split execution not found");
    }
    return execution;
  }

  async getProfile(userId: string): Promise<AdminProfile> {
    const profile = await this.repository.findAdminProfile(userId);
    if (!profile) {
      throw new HttpError(404, "Admin profile not found");
    }
    return profile;
  }

  async updateProfile(
    userId: string,
    update: Partial<Pick<AdminProfile, "name" | "phoneNumber">>,
  ): Promise<AdminProfile> {
    const profile = await this.repository.updateAdminProfile(userId, update);
    if (!profile) {
      throw new HttpError(404, "Admin profile not found");
    }
    return profile;
  }
}
