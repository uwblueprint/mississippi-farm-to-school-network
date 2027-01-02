import { FormQuestion, FormSection, LockedFormField } from '@/types';

// Mirrored in frontend/src/lib/utils/farmers-market-form.ts; keep the two in step.

/** A farmers market still needs a name and a map pin, and a way to reach someone. */
const REQUIRED_LOCKED_FIELDS: ReadonlySet<LockedFormField> = new Set([
  LockedFormField.FARM_NAME,
  LockedFormField.FARM_ADDRESS,
  LockedFormField.COUNTY,
  LockedFormField.PRIMARY_PHONE,
]);
const REQUIRED_QUESTION_IDS: ReadonlySet<string> = new Set(['primary_contact_name']);

function keepsRequired(question: FormQuestion): boolean {
  return question.lockedField
    ? REQUIRED_LOCKED_FIELDS.has(question.lockedField)
    : REQUIRED_QUESTION_IDS.has(question.id);
}

/**
 * The form as an admin fills it in for a farmers market: no farm number, and only the
 * basic contact questions stay required (if the form requires them at all).
 */
export function farmersMarketSections(sections: FormSection[]): FormSection[] {
  return sections.map((section) => ({
    ...section,
    questions: section.questions
      .filter((question) => question.lockedField !== LockedFormField.USDA_FARM_ID)
      .map((question) => ({ ...question, required: question.required && keepsRequired(question) })),
  }));
}
