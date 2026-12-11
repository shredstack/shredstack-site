/** The validated questionnaire config (shape only; library and source references: tests/questionnaire/config.test.ts). */
import { QuestionnaireConfigSchema, type QuestionnaireConfig } from "@/lib/fitness-profile/questionnaire/schema";
import { QUESTIONNAIRE_CONFIG } from "./items";

export { QUESTIONNAIRE_VERSION } from "./items";

export const QUESTIONNAIRE: QuestionnaireConfig = QuestionnaireConfigSchema.parse(QUESTIONNAIRE_CONFIG);
