import { DEFAULT_FORM_SECTIONS } from '@/constants/defaultForm';
import { FormQuestionType, FormSection } from '@/types';
import { withFarmInfoQuestions } from '@/utilities/farmInfoForm';
import { allQuestions, normalizeFormSections, validateAnswers } from '@/utilities/formAnswers';

const ADDED = [
  'about_us',
  'primary_contact_name',
  'growing_practices_other',
  'food_safety_other',
  'farmers_markets',
];
const asOptions = (labels: string[]) => labels.map((label) => ({ id: label, label }));

/** The form as it was before these questions, with an admin's own edits on top. */
function olderForm(): FormSection[] {
  const sections: FormSection[] = JSON.parse(JSON.stringify(DEFAULT_FORM_SECTIONS));
  for (const section of sections) {
    section.questions = section.questions.filter((q) => !ADDED.includes(q.id));
    for (const q of section.questions) {
      if (q.id === 'location_type') q.required = false;
      if (q.id === 'growing_practices') q.label = 'How do you grow?';
      if (q.id === 'growing_practices' || q.id === 'food_safety_certifications') {
        q.options = q.options.filter((option) => option.id !== 'Other');
      }
      if (q.id === 'seasonal_products') q.options = asOptions(['Fruits and Vegetables', 'Herbs']);
      if (q.id === 'seasonal_products_detail') q.showIf!.optionIds = ['Herbs'];
      if (q.id === 'dairy_eggs_detail') q.showIf!.optionIds = [];
      if (q.id === 'minimum_order') q.type = FormQuestionType.NUMBER;
    }
  }
  sections
    .find((section) => section.id === 'other_details')!
    .questions.push({
      ...allQuestions(DEFAULT_FORM_SECTIONS).find((q) => q.id === 'farmers_markets')!,
      id: 'csa_pickup_spots',
      label: 'Pick-up Locations:',
    });
  return sections;
}

const find = (sections: FormSection[], id: string) =>
  allQuestions(sections).find((q) => q.id === id)!;

describe('withFarmInfoQuestions', () => {
  const result = normalizeFormSections(withFarmInfoQuestions(olderForm()));

  test('adds the missing questions and makes location type required', () => {
    const ids = allQuestions(result).map((q) => q.id);
    for (const id of ADDED) expect(ids.filter((other) => other === id)).toHaveLength(1);
    expect(find(result, 'location_type').required).toBe(true);
    expect(find(result, 'minimum_order').type).toBe(FormQuestionType.TEXT);
  });

  test('keeps admin edits and questions it does not know', () => {
    expect(find(result, 'growing_practices').label).toBe('How do you grow?');
    expect(find(result, 'csa_pickup_spots').label).toBe('Pick-up Locations:');
  });

  test('offers both Other and None of the above, with None on its own', () => {
    for (const id of ['growing_practices', 'food_safety_certifications']) {
      const question = find(result, id);
      expect(question.options.map((option) => option.id).slice(-2)).toEqual([
        'Other',
        'None of the above',
      ]);
      expect(question.exclusiveOptionId).toBe('None of the above');
    }
    expect(
      validateAnswers(result, {
        primary_contact_name: 'Test',
        location_type: ['CSA Available', 'Pickup'],
        growing_practices: ['None of the above'],
        food_safety_certifications: ['None of the above'],
      })
    ).toMatchObject({ food_safety_certifications: ['None of the above'] });
  });

  test('changes nothing the second time, and never its input', () => {
    expect(normalizeFormSections(withFarmInfoQuestions(result))).toEqual(result);
    const input = olderForm();
    withFarmInfoQuestions(input);
    expect(input).toEqual(olderForm());
  });
});
