import { DEFAULT_FORM_SECTIONS } from '@/constants/defaultForm';
import { FormSection } from '@/types';
import { withFarmInfoQuestions } from '@/utilities/farmInfoForm';
import { allQuestions, legacyFarmFields, validateAnswers } from '@/utilities/formAnswers';

// "CSA Farms" was renamed "CSA Available". Forms published before keep the old choice.
const oldForm: FormSection[] = DEFAULT_FORM_SECTIONS.map((section) => ({
  ...section,
  questions: section.questions.map((question) =>
    question.id === 'location_type'
      ? {
          ...question,
          options: question.options.map((option) =>
            option.id === 'CSA Available' ? { id: 'CSA Farms', label: 'CSA Farms' } : option
          ),
        }
      : question
  ),
}));
// Just the section with location type, so the rest of the form's required questions
// don't need answers.
const profileOnly = (sections: FormSection[]) =>
  sections.filter((section) => section.id === 'farm_profile');
const answers = {
  location_type: ['CSA Farms', 'Pickup'],
  growing_practices: ['None of the above'],
};

test('a farm on an old form is saved as CSA Available', () => {
  const form = profileOnly(oldForm);
  const fields = legacyFarmFields(form, validateAnswers(form, answers));
  expect(fields.location_type).toEqual(['CSA Available', 'Pickup']);
});

test('republishing relabels the old choice but keeps its id', () => {
  const updated = withFarmInfoQuestions(oldForm);
  const options = allQuestions(updated).find((q) => q.id === 'location_type')!.options;
  expect(options).toContainEqual({ id: 'CSA Farms', label: 'CSA Available' });
  // Answers saved on the old version still validate on the new one.
  expect(validateAnswers(profileOnly(updated), answers).location_type).toEqual([
    'CSA Farms',
    'Pickup',
  ]);
});
