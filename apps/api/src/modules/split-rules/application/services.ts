import { HttpError } from "../../../core/http/error-handler.js";
import type {
  CreateSplitRule,
  SplitRule,
  SplitRuleRepository,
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

  list(userId: string): Promise<SplitRule[]> {
    return this.repository.findAllByUserId(userId);
  }
}
