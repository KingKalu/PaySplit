import { prisma } from "../../../core/prisma.js";
import { SplitRuleService } from "../application/services.js";
import { PrismaSplitRuleRepository } from "../infrastructure/prisma_split_rule_repository.js";

const splitRuleRepository = new PrismaSplitRuleRepository(prisma);

export const splitRuleService = new SplitRuleService(splitRuleRepository);
