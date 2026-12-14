import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../../../generated/prisma/client.js";
import { formatMinorUnits } from "../../../shared/domain/minor-units.js";
import type { IEmailProvider } from "../../../shared/domain/email-provider.js";

export type NotificationPreferences = {
  salaryReceivedEmail: boolean;
  transferEmail: boolean;
  monthlySummaryEmail: boolean;
};

export class NotificationService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly emailProvider: IEmailProvider,
  ) {}

  async getPreferences(userId: string): Promise<NotificationPreferences> {
    const preference = await this.prisma.notificationPreference.findUnique({
      where: { userId },
    });
    return preference ?? {
      salaryReceivedEmail: true,
      transferEmail: true,
      monthlySummaryEmail: true,
    };
  }

  async updatePreferences(
    userId: string,
    update: NotificationPreferences,
  ): Promise<NotificationPreferences> {
    return this.prisma.notificationPreference.upsert({
      where: { userId },
      create: { userId, ...update },
      update,
      select: {
        salaryReceivedEmail: true,
        transferEmail: true,
        monthlySummaryEmail: true,
      },
    });
  }

  async notifySalaryReceived(providerTransactionId: string): Promise<void> {
    const payment = await this.prisma.salaryPayment.findUnique({
      where: { providerTransactionId },
      include: { user: { select: { id: true, email: true } } },
    });
    if (!payment) return;
    if (!(await this.getPreferences(payment.userId)).salaryReceivedEmail) return;

    await this.enqueueAndSend({
      userId: payment.userId,
      email: payment.user.email,
      type: "SALARY_RECEIVED",
      reference: `salary-received:${payment.id}`,
      subject: "Salary received",
      body: `We confirmed a salary receipt of ${payment.currency} ${formatMinorUnits(payment.amountPaid)}.`,
    });
  }

  async notifyTransfer(
    allocationId: string,
    succeeded: boolean,
  ): Promise<void> {
    const allocation = await this.prisma.splitAllocation.findUnique({
      where: { id: allocationId },
      include: {
        execution: {
          select: {
            userId: true,
            user: { select: { email: true } },
            currency: true,
          },
        },
      },
    });
    if (!allocation) return;
    if (!(await this.getPreferences(allocation.execution.userId)).transferEmail)
      return;

    await this.enqueueAndSend({
      userId: allocation.execution.userId,
      email: allocation.execution.user.email,
      type: succeeded ? "TRANSFER_SUCCEEDED" : "TRANSFER_FAILED",
      reference: `transfer:${allocation.id}:${succeeded ? "succeeded" : "failed"}`,
      subject: succeeded ? "Beneficiary transfer successful" : "Beneficiary transfer failed",
      body: succeeded
        ? `Your ${allocation.execution.currency} ${formatMinorUnits(allocation.requestedAmount)} transfer to ${allocation.destinationName} was successful.`
        : `Your transfer to ${allocation.destinationName} failed${allocation.failureReason ? `: ${allocation.failureReason}` : "."}`,
    });
  }

  async sendMonthlySummaries(now = new Date()): Promise<void> {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const users = await this.prisma.user.findMany({
      select: { id: true, email: true },
    });

    for (const user of users) {
      if (!(await this.getPreferences(user.id)).monthlySummaryEmail) continue;
      const executions = await this.prisma.splitExecution.findMany({
        where: { userId: user.id, createdAt: { gte: start, lt: end } },
        select: { sourceAmount: true, remainingAmount: true },
      });
      const source = executions.reduce((total, item) => total + item.sourceAmount, 0n);
      const remaining = executions.reduce(
        (total, item) => total + item.remainingAmount,
        0n,
      );
      await this.enqueueAndSend({
        userId: user.id,
        email: user.email,
        type: "MONTHLY_SPLIT_SUMMARY",
        reference: `monthly-split:${user.id}:${start.toISOString().slice(0, 7)}`,
        subject: "Your monthly split summary",
        body: `Salary split summary for ${start.toISOString().slice(0, 7)}: source ${formatMinorUnits(source)}, remaining ${formatMinorUnits(remaining)}.`,
      });
    }
  }

  private async enqueueAndSend(input: {
    userId: string;
    email: string;
    type: "SALARY_RECEIVED" | "TRANSFER_SUCCEEDED" | "TRANSFER_FAILED" | "MONTHLY_SPLIT_SUMMARY";
    reference: string;
    subject: string;
    body: string;
  }): Promise<void> {
    const existing = await this.prisma.notification.findUnique({
      where: { reference: input.reference },
    });
    if (existing?.status === "SENT") return;

    const notification = existing ??
      await this.prisma.notification.create({
        data: {
          userId: input.userId,
          type: input.type,
          channel: "EMAIL",
          status: "PENDING",
          subject: input.subject,
          body: input.body,
          reference: input.reference,
        },
      });

    try {
      await this.emailProvider.send({
        to: input.email,
        subject: input.subject,
        text: input.body,
      });
      await this.prisma.notification.update({
        where: { id: notification.id },
        data: {
          status: "SENT",
          sentAt: new Date(),
          providerId: randomUUID(),
          failureReason: null,
        },
      });
    } catch (error) {
      await this.prisma.notification.update({
        where: { id: notification.id },
        data: {
          status: "FAILED",
          failureReason: error instanceof Error ? error.message : "Email delivery failed",
        },
      });
    }
  }
}
