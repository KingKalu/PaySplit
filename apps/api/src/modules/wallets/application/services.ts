import { HttpError } from "../../../core/http/error-handler.js";
import type {
  CreateWallet,
  UpdateWallet,
  Wallet,
  WalletDetails,
  WalletMovement,
  WalletRepository,
} from "../domain/interfaces.js";

export class WalletService {
  constructor(private readonly walletRepository: WalletRepository) {}

  create(userId: string, wallet: CreateWallet): Promise<Wallet> {
    return this.walletRepository.create(userId, wallet);
  }

  list(userId: string): Promise<Wallet[]> {
    return this.walletRepository.findAllByUserId(userId);
  }

  async get(userId: string, walletId: string): Promise<Wallet> {
    const wallet = await this.walletRepository.findById(userId, walletId);
    if (!wallet) {
      throw new HttpError(404, "Wallet not found");
    }

    return wallet;
  }

  async getDetails(userId: string, walletId: string): Promise<WalletDetails> {
    const details = await this.walletRepository.findDetailsById(
      userId,
      walletId,
    );
    if (!details) {
      throw new HttpError(404, "Wallet not found");
    }

    return details;
  }

  moveToSalary(
    userId: string,
    walletId: string,
    amount: bigint,
    idempotencyKey: string,
  ): Promise<WalletMovement> {
    return this.walletRepository.moveToSalary(
      userId,
      walletId,
      amount,
      idempotencyKey,
    );
  }

  async update(
    userId: string,
    walletId: string,
    update: UpdateWallet,
  ): Promise<Wallet> {
    const wallet = await this.walletRepository.updateById(
      userId,
      walletId,
      update,
    );
    if (!wallet) {
      throw new HttpError(404, "Wallet not found");
    }

    return wallet;
  }

  async delete(userId: string, walletId: string): Promise<void> {
    const result = await this.walletRepository.deleteIfSafe(userId, walletId);
    if (result === "NOT_FOUND") {
      throw new HttpError(404, "Wallet not found");
    }
    if (result === "NON_ZERO_BALANCE") {
      throw new HttpError(
        409,
        "Wallet with a non-zero balance cannot be deleted",
      );
    }
    if (result === "PENDING_TRANSACTIONS") {
      throw new HttpError(
        409,
        "Wallet with pending transactions cannot be deleted",
      );
    }
  }
}
