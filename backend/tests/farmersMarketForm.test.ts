import { DEFAULT_FORM_SECTIONS } from '@/constants/defaultForm';
import { CreateFarmInput, LockedFormField } from '@/types';
import { farmersMarketSections } from '@/utilities/farmersMarketForm';
import { allQuestions, checkLockedFields, validateAnswers } from '@/utilities/formAnswers';

const marketSections = farmersMarketSections(DEFAULT_FORM_SECTIONS);

const input = (fields: Partial<CreateFarmInput> = {}): CreateFarmInput => ({
  usda_farm_id: '',
  farm_name: 'Jackson Farmers Market',
  primary_phone: '6015550100',
  primary_email: '',
  farm_address: '123 Main St, Jackson, MS',
  county: 'Hinds',
  location: { lat: 32.3, lng: -90.2 },
  formVersionId: 'v1',
  answers: {},
  ...fields,
});

describe('farmersMarketSections', () => {
  test('drops the farm number question', () => {
    expect(
      allQuestions(marketSections).some((q) => q.lockedField === LockedFormField.USDA_FARM_ID)
    ).toBe(false);
  });

  test('only keeps the basic contact questions required', () => {
    const required = allQuestions(marketSections)
      .filter((q) => q.required)
      .map((q) => q.lockedField ?? q.id);
    expect(required.sort()).toEqual(
      ['COUNTY', 'FARM_ADDRESS', 'FARM_NAME', 'PRIMARY_PHONE', 'primary_contact_name'].sort()
    );
  });

  test('accepts a market with only its contact name answered and no email or farm number', () => {
    expect(() => checkLockedFields(marketSections, input())).not.toThrow();
    expect(validateAnswers(marketSections, { primary_contact_name: 'Jane Smith' })).toEqual({
      primary_contact_name: 'Jane Smith',
    });
  });

  test('still requires the contact name and phone', () => {
    expect(() => validateAnswers(marketSections, {})).toThrow(/Name/);
    expect(() => checkLockedFields(marketSections, input({ primary_phone: '' }))).toThrow(
      /Phone Number/
    );
  });

  test('leaves the regular farm form unchanged', () => {
    expect(() => checkLockedFields(DEFAULT_FORM_SECTIONS, input())).toThrow(/Farm Number/);
  });
});
