import { HttpError } from "../../../core/http/error-handler.js";
import type {
  ChangeSplitRuleStatusResult,
  CreateSplitRule,
  SplitRule,
  SplitRuleDestinationType,
  SplitRuleListItem,
  SplitRuleRepository,
  SplitRuleStatus,
  UpdateSplitRule,
  UpdateSplitRuleResult,
} from "../domain/interfaces.js";

export class SplitRuleService {
  constructor(private readonly repository: SplitRuleRepository) {}

  async create(userId: string, input: CreateSplitRule): Promise<SplitRule> {
    const result = await this.repository.create(userId, input);
    if (result.kind === "DESTINATION_NOT_FOUND") {
      throw new HttpError(404, "Split rule destination not found");
    }
    if (result.kind === "DESTINATION_CONFLICT") {
      throw new HttpError(
        409,
        "A split rule already exists for this destination",
      );
    }

    return result.rule;
  }

  list(userId: string): Promise<SplitRuleListItem[]> {
    return this.repository.findAllByUserId(userId);
  }

  async get(userId: string, ruleId: string): Promise<SplitRule> {
    const rule = await this.repository.findById(userId, ruleId);
    if (!rule) {
      throw new HttpError(404, "Split rule not found");
    }

    return rule;
  }

  async getForDestination(
    userId: string,
    destinationType: SplitRuleDestinationType,
    destinationId: string,
  ): Promise<SplitRule> {
    const rule = await this.repository.findByDestination(
      userId,
      destinationType,
      destinationId,
    );
    if (!rule) {
      throw new HttpError(404, "Split rule not found");
    }

    return rule;
  }

  async update(
    userId: string,
    ruleId: string,
    input: UpdateSplitRule,
  ): Promise<SplitRule> {
    const result = await this.repository.updateById(userId, ruleId, input);
    return this.getUpdatedRule(result);
  }

  async pause(userId: string, ruleId: string): Promise<SplitRule> {
    const result = await this.repository.changeStatus(
      userId,
      ruleId,
      "ACTIVE",
      "PAUSED",
    );
    return this.getStatusChangedRule(result, "ACTIVE", "PAUSED");
  }

  async resume(userId: string, ruleId: string): Promise<SplitRule> {
    const result = await this.repository.changeStatus(
      userId,
      ruleId,
      "PAUSED",
      "ACTIVE",
    );
    return this.getStatusChangedRule(result, "PAUSED", "ACTIVE");
  }

  async activate(userId: string, ruleId: string): Promise<SplitRule> {
    const result = await this.repository.changeStatus(
      userId,
      ruleId,
      "DRAFT",
      "ACTIVE",
    );
    if (result.kind === "NOT_FOUND") {
      throw new HttpError(404, "Split rule not found");
    }
    if (result.kind === "STATUS_CONFLICT") {
      throw new HttpError(409, "Only draft split rules can be activated");
    }

    return result.rule;
  }

  async delete(userId: string, ruleId: string): Promise<void> {
    const deleted = await this.repository.deleteById(userId, ruleId);
    if (!deleted) {
      throw new HttpError(404, "Split rule not found");
    }
  }

  private getUpdatedRule(result: UpdateSplitRuleResult): SplitRule {
    if (result.kind === "NOT_FOUND") {
      throw new HttpError(404, "Split rule not found");
    }
    if (result.kind === "DESTINATION_NOT_FOUND") {
      throw new HttpError(404, "Split rule destination not found");
    }
    if (result.kind === "DESTINATION_CONFLICT") {
      throw new HttpError(
        409,
        "A split rule already exists for this destination",
      );
    }

    return result.rule;
  }

  private getStatusChangedRule(
    result: ChangeSplitRuleStatusResult,
    expectedStatus: SplitRuleStatus,
    targetStatus: SplitRuleStatus,
  ): SplitRule {
    if (result.kind === "NOT_FOUND") {
      throw new HttpError(404, "Split rule not found");
    }
    if (result.kind === "STATUS_CONFLICT") {
      throw new HttpError(
        409,
        `Only ${expectedStatus.toLowerCase()} split rules can be ${targetStatus.toLowerCase()}`,
      );
    }

    return result.rule;
  }
}
