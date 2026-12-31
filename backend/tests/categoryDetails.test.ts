import { DEFAULT_FORM_SECTIONS } from '@/constants/defaultForm';
import { FormSection } from '@/types';
import { legacyFarmFields, validateAnswers } from '@/utilities/formAnswers';

// The farm form shows one box per checked product choice and sends them together as
// "Choice: items" lines (see categoryDetailGroup in the frontend's product-details.ts).
const sections = DEFAULT_FORM_SECTIONS.filter((section) => section.id === 'products_offered');

describe('per-category product details', () => {
  test('keeps one trimmed line per checked choice, in the form order', () => {
    const cleaned = validateAnswers(sections, {
      seasonal_products: ['Herbs', 'Fruits', 'Vegetables', 'Eggs'],
      seasonal_products_detail: 'Vegetables: kale \nFruits:  apples, pears \nHerbs: basil',
      dairy_eggs_detail: 'Eggs: duck eggs',
    });
    expect(cleaned.seasonal_products_detail).toBe(
      'Fruits: apples, pears\nVegetables: kale\nHerbs: basil'
    );
    expect(cleaned.dairy_eggs_detail).toBe('Eggs: duck eggs');
  });

  test('drops the notes of a choice that was unchecked', () => {
    const cleaned = validateAnswers(sections, {
      meat_products: ['Beef'],
      meat_products_detail: 'Beef: brisket\nPoultry: whole chicken',
    });
    expect(cleaned.meat_products_detail).toBe('Beef: brisket');
  });

  test('drops the answer when only unchecked choices had notes', () => {
    const cleaned = validateAnswers(sections, {
      other_products: ['Honey'],
      other_products_detail: 'Flowers: sunflowers',
    });
    expect(cleaned.other_products_detail).toBeUndefined();
  });

  test('keeps an older one-paragraph answer as typed', () => {
    const cleaned = validateAnswers(sections, {
      seasonal_products: ['Fruits', 'Vegetables'],
      seasonal_products_detail: 'Tomatoes, okra, and peaches all summer.',
    });
    expect(cleaned.seasonal_products_detail).toBe('Tomatoes, okra, and peaches all summer.');
  });

  test('copies the cleaned lines onto the farm fields', () => {
    const cleaned = validateAnswers(sections, {
      other_products: ['Honey', 'Other'],
      other_products_detail: 'Honey: wildflower\nOther: pecans',
    });
    expect(legacyFarmFields(sections, cleaned).other_products_detail).toBe(
      'Honey: wildflower\nOther: pecans'
    );
  });
});

// Review findings: each test is one reported scenario.
const withOptions = (
  questionId: string,
  options: Array<{ id: string; label: string }>,
  showIfOptionIds?: string[]
): FormSection[] =>
  sections.map((section) => ({
    ...section,
    questions: section.questions.map((question) => {
      if (question.id === questionId) return { ...question, options };
      if (showIfOptionIds && question.showIf?.questionId === questionId) {
        return { ...question, showIf: { questionId, optionIds: showIfOptionIds } };
      }
      return question;
    }),
  }));

test('keeps loose text in a labeled answer on the line before it, or the first checked choice', () => {
  const cleaned = validateAnswers(sections, {
    seasonal_products: ['Fruits', 'Vegetables'],
    seasonal_products_detail: 'We grow lots!\nFruits: peaches\nAlso okra and squash in summer',
  });
  expect(cleaned.seasonal_products_detail).toBe(
    'Fruits: We grow lots!, peaches, Also okra and squash in summer'
  );
});

test('a form from before the split saves one line per product of a combined choice', () => {
  const oldForm = withOptions(
    'seasonal_products',
    [
      { id: 'Fruits and Vegetables', label: 'Fruits and Vegetables' },
      { id: 'Dairy and Eggs', label: 'Dairy and Eggs' },
      { id: 'Herbs', label: 'Herbs' },
    ],
    []
  ).map((section) => ({
    ...section,
    questions: section.questions.filter((question) => question.id !== 'dairy_eggs_detail'),
  }));
  const cleaned = validateAnswers(oldForm, {
    seasonal_products: ['Fruits and Vegetables', 'Dairy and Eggs'],
    seasonal_products_detail: 'Fruits: peaches\nVegetables: okra\nEggs: duck eggs\nHerbs: basil',
  });
  // Herbs isn't checked, so its line goes; the rest match the map's Fruits, Vegetables, Eggs.
  expect(cleaned.seasonal_products_detail).toBe(
    'Fruits: peaches\nVegetables: okra\nEggs: duck eggs'
  );
});

test('lines are saved under the label, which is what the farm fields hold', () => {
  const relabeled = withOptions('other_products', [
    { id: 'Honey', label: 'Honey' },
    { id: 'Seedlings & Plants', label: 'Seedlings' },
  ]);
  const cleaned = validateAnswers(relabeled, {
    other_products: ['Seedlings & Plants'],
    other_products_detail: 'Seedlings: tomato starts',
  });
  const fields = legacyFarmFields(relabeled, cleaned);
  expect(fields.other_products).toEqual(['Seedlings']);
  expect(fields.other_products_detail).toBe('Seedlings: tomato starts');
});
