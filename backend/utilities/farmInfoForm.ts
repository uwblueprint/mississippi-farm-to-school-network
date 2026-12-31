import { DEFAULT_FORM_SECTIONS } from '@/constants/defaultForm';
import { CSA_LOCATION, OLD_CSA_LOCATION } from '@/constants/farmOptions';
import { FormOption, FormQuestion, FormSection } from '@/types';
import { allQuestions } from '@/utilities/formAnswers';

const OLD_SEASONAL_LABEL = 'Seasonal product and products offered';

/** Questions to add if the form lacks them, each placed after `after` (or first in its section). */
const ADDED: Array<{ id: string; section: string; after: string | null }> = [
  { id: 'about_us', section: 'farm_basics', after: 'farm_name' },
  { id: 'primary_contact_name', section: 'primary_contact', after: null },
  { id: 'location_type', section: 'farm_profile', after: null },
  { id: 'growing_practices_other', section: 'farm_profile', after: 'growing_practices' },
  { id: 'dairy_eggs_detail', section: 'products_offered', after: 'seasonal_products_detail' },
  { id: 'food_safety_other', section: 'other_details', after: 'food_safety_certifications' },
  { id: 'farmers_markets', section: 'other_details', after: 'farm_experiences' },
];

const defaults = new Map(allQuestions(DEFAULT_FORM_SECTIONS).map((q) => [q.id, q]));

/** Keeps the form's own choices (with any edited labels) and adds the default ones it lacks. */
function mergeOptions(current: FormOption[], wanted: FormOption[]): FormOption[] {
  const byId = new Map(current.map((option) => [option.id, option]));
  const wantedIds = new Set(wanted.map((option) => option.id));
  return [
    ...current.filter((option) => !wantedIds.has(option.id)),
    ...wanted.map((option) => byId.get(option.id) ?? option),
  ];
}

function updateQuestion(question: FormQuestion): FormQuestion {
  const wanted = defaults.get(question.id);
  if (!wanted) return question;
  switch (question.id) {
    case 'primary_contact_name':
      return { ...question, required: true };
    case 'location_type':
      // "CSA Farms" is now "CSA Available". The choice keeps its id, so answers saved
      // on earlier versions stay valid; only the label farmers see changes.
      return {
        ...question,
        required: true,
        options: question.options.map((option) =>
          option.label === OLD_CSA_LOCATION ? { ...option, label: CSA_LOCATION } : option
        ),
      };
    case 'growing_practices':
    case 'food_safety_certifications':
      return {
        ...question,
        options: mergeOptions(question.options, wanted.options),
        exclusiveOptionId: wanted.exclusiveOptionId,
      };
    case 'seasonal_products':
      // The combined choices are split up, so the old ones are replaced, not kept.
      return {
        ...question,
        label: question.label === OLD_SEASONAL_LABEL ? wanted.label : question.label,
        options: wanted.options,
      };
    case 'seasonal_products_detail':
    case 'dairy_eggs_detail':
      return { ...question, showIf: wanted.showIf };
    case 'minimum_order':
      return { ...question, type: wanted.type, placeholder: wanted.placeholder };
    default:
      return question;
  }
}

/**
 * Adds the farm info questions (about us, contact name, location type, "Other"
 * descriptions, farmers markets) to a published form, leaving every other
 * question, label and section as the admins have it. Running it again on its own
 * result changes nothing.
 */
export function withFarmInfoQuestions(sections: FormSection[]): FormSection[] {
  const updated = sections.map((section) => ({
    ...section,
    questions: section.questions.map(updateQuestion),
  }));

  for (const { id, section: sectionId, after } of ADDED) {
    if (allQuestions(updated).some((question) => question.id === id)) continue;
    const target =
      updated.find((section) => after && section.questions.some((q) => q.id === after)) ??
      updated.find((section) => section.id === sectionId);
    if (!target) throw new Error(`The form has no "${sectionId}" section to add "${id}" to.`);
    const index = target.questions.findIndex((question) => question.id === after);
    target.questions.splice(index + 1, 0, defaults.get(id)!);
  }
  return updated;
}
