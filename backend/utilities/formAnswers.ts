import { UserInputError } from 'apollo-server';
import { ESSENTIAL_FIELDS, LOCKED_QUESTIONS } from '@/constants/defaultForm';
import { CSA_LOCATION, OLD_CSA_LOCATION } from '@/constants/farmOptions';
import {
  CreateFarmInput,
  FormAnswers,
  FormAnswerValue,
  FormQuestion,
  FormQuestionType,
  FormSection,
  LockedFormField,
} from '@/types';

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const URL_PATTERN = /^(https?:\/\/)?([\w-]+\.)+[\w-]{2,}(\/[^\s]*)?$/i;
const MAX_TEXT_LENGTH = 5000;

/**
 * Adds https:// to a link typed without a protocol (e.g. "example.com"). Saved without
 * one, the link is treated by browsers as a page on our own site.
 */
export function withProtocol(url: string): string {
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

// Questions whose answers are also copied onto the farm's own fields, because
// the map filters, farm pages and admin table read those fields. Their ids are
// the field names (see DEFAULT_FORM_SECTIONS).
const CHECKBOX_FIELDS = [
  'growing_practices',
  'seasonal_products',
  'meat_products',
  'other_products',
  'food_safety_certifications',
  'farm_experiences',
  'farm_characteristics',
  'farm_to_school_sales',
  'location_type',
] as const;
const TEXT_FIELDS = [
  'about_us',
  'primary_contact_name',
  'seasonal_products_detail',
  'dairy_eggs_detail',
  'meat_products_detail',
  'other_products_detail',
  'growing_practices_other',
  'food_safety_other',
  'f2s_experience',
  'delivery_details',
  'website',
  'farmers_markets',
  'minimum_order',
] as const;
const SOCIAL_QUESTIONS = {
  social_instagram: 'instagram',
  social_facebook: 'facebook',
  social_other: 'other',
} as const;

/** Question ids whose answers are copied onto a farm field (social ones onto social_media). */
export const LEGACY_QUESTION_IDS: ReadonlySet<string> = new Set([
  ...CHECKBOX_FIELDS,
  ...TEXT_FIELDS,
  ...Object.keys(SOCIAL_QUESTIONS),
]);

export type LegacyFarmFields = Record<(typeof CHECKBOX_FIELDS)[number], string[]> &
  Record<(typeof TEXT_FIELDS)[number], string | null> & {
    // Only the keys the form manages; callers merge it into any existing social_media.
    social_media: Record<string, string>;
  };

export function allQuestions(sections: FormSection[]): FormQuestion[] {
  return sections.flatMap((section) => section.questions);
}

function text(value: unknown, field: string, required = false): string | null {
  if (value != null && typeof value !== 'string') {
    throw new UserInputError(`${field} must be text.`);
  }
  const trimmed = value?.trim() || null;
  if (required && !trimmed) throw new UserInputError(`${field} is required.`);
  if (trimmed && trimmed.length > MAX_TEXT_LENGTH)
    throw new UserInputError(`${field} is too long.`);
  return trimmed;
}

/**
 * Checks a form an admin is publishing and returns it in canonical form. Locked
 * questions keep the admin's wording, but always fill the same farm field. The ones
 * in ESSENTIAL_FIELDS stay required and can't be dropped.
 */
const PHOTOS_QUESTION_ID = LOCKED_QUESTIONS[LockedFormField.PHOTOS].id;

/**
 * Puts the Photos question last, alone in its own section at the end of the form. Any
 * other questions in its section move to the end of the section before it, so every
 * other question keeps its order (and conditions still point at earlier questions).
 * Must match photosLast in the frontend's form-answers.ts.
 */
export function photosLast(sections: FormSection[]): FormSection[] {
  const index = sections.findIndex((section) =>
    (section.questions ?? []).some((question) => question.id === PHOTOS_QUESTION_ID)
  );
  if (index === -1) return sections;

  const photosSection = sections[index];
  const photos = photosSection.questions.find((question) => question.id === PHOTOS_QUESTION_ID)!;
  const others = photosSection.questions.filter((question) => question.id !== PHOTOS_QUESTION_ID);
  const rest = sections.filter((_, i) => i !== index);

  if (others.length > 0) {
    if (rest.length === 0) {
      // Photos shared the only section; give the other questions their own.
      rest.push({ id: `${photosSection.id}_questions`, title: 'Other Details', questions: others });
    } else {
      const target = Math.max(index - 1, 0);
      rest[target] = { ...rest[target], questions: [...(rest[target].questions ?? []), ...others] };
    }
  }
  return [...rest, { ...photosSection, questions: [photos] }];
}

export function normalizeFormSections(input: FormSection[]): FormSection[] {
  if (!input?.length) throw new UserInputError('The form needs at least one section.');
  const sections = photosLast(input);

  const sectionIds = new Set<string>();
  const seen = new Map<string, FormQuestion>();
  const checkId = (id: string, ids: Set<string>) => {
    if (!ID_PATTERN.test(id ?? '') || ids.has(id)) {
      throw new UserInputError(`Id "${id}" is invalid or repeated.`);
    }
    ids.add(id);
  };
  const questionIds = new Set<string>();

  const normalized = sections.map((section) => {
    checkId(section.id, sectionIds);
    const questions = (section.questions ?? []).map((input): FormQuestion => {
      checkId(input.id, questionIds);
      const locked = Object.values(LOCKED_QUESTIONS).find((question) => question.id === input.id);
      if (locked || input.type === FormQuestionType.LOCKED) {
        if (!locked || input.lockedField !== locked.lockedField) {
          throw new UserInputError(`Question "${input.id}" is not a locked question.`);
        }
        const label = text(input.label, 'Question label', true)!;
        const field = locked.lockedField!;
        const question: FormQuestion = {
          ...locked,
          label,
          // Photos are uploaded after the farm is created, so they can't be required.
          required:
            ESSENTIAL_FIELDS.has(field) ||
            (field !== LockedFormField.PHOTOS && Boolean(input.required)),
          placeholder: text(input.placeholder, `"${label}" placeholder`),
          helpText: text(input.helpText, `"${label}" help text`),
        };
        seen.set(question.id, question);
        return question;
      }

      const label = text(input.label, 'Question label', true)!;
      const question: FormQuestion = {
        id: input.id,
        type: input.type,
        label,
        required: Boolean(input.required),
        placeholder: text(input.placeholder, `"${label}" placeholder`),
        helpText: text(input.helpText, `"${label}" help text`),
        options: [],
        exclusiveOptionId: null,
        showIf: null,
        lockedField: null,
      };

      if (input.type === FormQuestionType.CHECKBOX) {
        const optionIds = new Set<string>();
        question.options = (input.options ?? []).map((option) => {
          if (!option.id || optionIds.has(option.id)) {
            throw new UserInputError(`"${label}" has a missing or repeated choice id.`);
          }
          optionIds.add(option.id);
          return { id: option.id, label: text(option.label, `A choice in "${label}"`, true)! };
        });
        if (optionIds.size === 0) throw new UserInputError(`"${label}" needs at least one choice.`);
        if (input.exclusiveOptionId != null && !optionIds.has(input.exclusiveOptionId)) {
          throw new UserInputError(`"${label}" marks a choice as exclusive that doesn't exist.`);
        }
        question.exclusiveOptionId = input.exclusiveOptionId ?? null;
      }

      if (input.showIf) {
        // Conditions may only point back at an earlier question, so they can't form a cycle.
        const target = seen.get(input.showIf.questionId);
        const optionIds = [...new Set(input.showIf.optionIds ?? [])];
        if (
          target?.type !== FormQuestionType.CHECKBOX ||
          optionIds.some((id) => !target.options.some((option) => option.id === id))
        ) {
          throw new UserInputError(
            `"${label}" depends on a question or choice that isn't above it.`
          );
        }
        question.showIf = { questionId: target.id, optionIds };
      }

      seen.set(question.id, question);
      return question;
    });

    return { id: section.id, title: text(section.title, 'Section title', true)!, questions };
  });

  const missing = [...ESSENTIAL_FIELDS]
    .map((field) => LOCKED_QUESTIONS[field])
    .filter((question) => !seen.has(question.id));
  if (missing.length > 0) {
    throw new UserInputError(`The form must keep: ${missing.map((q) => q.label).join(', ')}.`);
  }
  return normalized;
}

function isEmptyAnswer(value: FormAnswerValue | undefined): boolean {
  return value == null || value === '' || (Array.isArray(value) && value.length === 0);
}

export function isQuestionVisible(question: FormQuestion, answers: FormAnswers): boolean {
  if (!question.showIf) return true;
  const selected = answers[question.showIf.questionId];
  if (!Array.isArray(selected) || selected.length === 0) return false;
  const { optionIds } = question.showIf;
  return optionIds.length === 0 || optionIds.some((id) => selected.includes(id));
}

function cleanAnswer(question: FormQuestion, value: unknown): FormAnswerValue {
  const label = `"${question.label}"`;
  switch (question.type) {
    case FormQuestionType.CHECKBOX: {
      if (value == null) return null;
      const selected = Array.isArray(value) ? value : [value];
      const invalid = selected.filter((id) => !question.options.some((option) => option.id === id));
      if (invalid.length > 0) {
        throw new UserInputError(`${label} has choices that don't exist: ${invalid.join(', ')}`);
      }
      if (
        question.exclusiveOptionId &&
        selected.includes(question.exclusiveOptionId) &&
        selected.length > 1
      ) {
        throw new UserInputError(`${label} can't combine that choice with others.`);
      }
      // Stored in the form's option order, without duplicates.
      return question.options.map((option) => option.id).filter((id) => selected.includes(id));
    }
    case FormQuestionType.NUMBER: {
      if (value == null || value === '') return null;
      const number = Number(value);
      if (!Number.isInteger(number) || number < 0) {
        throw new UserInputError(`${label} must be a whole number.`);
      }
      return number;
    }
    default: {
      const answer = text(value, label);
      if (question.type !== FormQuestionType.URL || !answer) return answer;
      if (!URL_PATTERN.test(answer)) throw new UserInputError(`${label} must be a valid URL.`);
      return withProtocol(answer);
    }
  }
}

/**
 * Detail questions the farm form shows as one box per checked choice (Fruits,
 * Vegetables, ...; Beef, Poultry, ...), saved together as one "Choice: items" line per
 * box, under the choice's label (what the farm's product fields hold). Must match
 * PER_CATEGORY_DETAIL_QUESTIONS in the frontend's product-details.ts.
 */
export const PER_CATEGORY_DETAIL_QUESTIONS: ReadonlySet<string> = new Set([
  'seasonal_products_detail',
  'dairy_eggs_detail',
  'meat_products_detail',
  'other_products_detail',
]);

/** Choices from before seasonal products were split up; each gets a box per product. */
const COMBINED_CHOICES: Record<string, string[]> = {
  'Fruits and Vegetables': ['Fruits', 'Vegetables'],
  'Dairy and Eggs': ['Dairy', 'Eggs'],
};

/**
 * Tidies a per-category detail answer: one trimmed line per checked choice that has
 * notes, in the form's order. A line naming no choice continues the line before it,
 * and text above the first line goes to the first checked choice, so nothing the
 * farmer typed is lost. A choice that's no longer checked loses its line. An older
 * answer written as one paragraph, with no such lines, is kept as typed. Must match
 * cleanCategoryAnswer in the frontend's product-details.ts.
 */
export function cleanCategoryDetails(
  question: FormQuestion,
  value: FormAnswerValue,
  questions: FormQuestion[],
  answers: FormAnswers
): FormAnswerValue {
  if (typeof value !== 'string' || !PER_CATEGORY_DETAIL_QUESTIONS.has(question.id)) return value;
  const condition = question.showIf;
  const source = condition && questions.find((q) => q.id === condition.questionId);
  if (!condition || !source) return value;

  const options = source.options.filter(
    (option) => condition.optionIds.length === 0 || condition.optionIds.includes(option.id)
  );
  const namesOf = (label: string) => COMBINED_CHOICES[label] ?? [label];
  const known = options.flatMap((option) => namesOf(option.label));
  const checked = answers[source.id];
  const selected = Array.isArray(checked) ? checked : [];
  const checkedNames = options
    .filter((option) => selected.includes(option.id))
    .flatMap((option) => namesOf(option.label));

  const join = (...parts: Array<string | undefined>) => parts.filter(Boolean).join(', ');
  const notes = new Map<string, string>();
  const leading: string[] = [];
  let current: string | null = null;
  for (const line of value.split('\n')) {
    const splitAt = line.indexOf(':');
    const name = splitAt > 0 ? line.slice(0, splitAt).trim() : '';
    if (name && known.includes(name)) {
      notes.set(name, join(notes.get(name), line.slice(splitAt + 1).trim()));
      current = name;
    } else if (line.trim()) {
      if (current) notes.set(current, join(notes.get(current), line.trim()));
      else leading.push(line.trim());
    }
  }
  if (current === null) return value;
  const first = checkedNames[0];
  if (first && leading.length > 0) notes.set(first, join(leading.join(', '), notes.get(first)));

  return (
    checkedNames
      .filter((name) => notes.get(name))
      .map((name) => `${name}: ${notes.get(name)}`)
      .join('\n') || null
  );
}

/**
 * Checks a farm's answers against the form version it's submitted on and returns
 * them cleaned up: trimmed, empty answers dropped, and answers to questions the
 * farmer couldn't see (their condition isn't met) dropped.
 */
export function validateAnswers(sections: FormSection[], answers: unknown): FormAnswers {
  if (answers == null || typeof answers !== 'object' || Array.isArray(answers)) {
    throw new UserInputError('answers must be an object keyed by question id.');
  }
  const raw = answers as Record<string, unknown>;
  const questions = allQuestions(sections).filter((q) => q.type !== FormQuestionType.LOCKED);

  const unknown = Object.keys(raw).filter((id) => !questions.some((q) => q.id === id));
  if (unknown.length > 0) {
    throw new UserInputError(`Unknown questions in answers: ${unknown.join(', ')}`);
  }

  const cleaned: FormAnswers = {};
  const missing: string[] = [];
  for (const question of questions) {
    if (!isQuestionVisible(question, cleaned)) continue;
    const value = cleanCategoryDetails(
      question,
      cleanAnswer(question, raw[question.id]),
      questions,
      cleaned
    );
    if (!isEmptyAnswer(value)) cleaned[question.id] = value;
    else if (question.required) missing.push(question.label);
  }
  if (missing.length > 0) throw new UserInputError(`Please answer: ${missing.join(', ')}`);
  return cleaned;
}

/** Rejects a new farm that leaves out a farm field the form requires. */
export function checkLockedFields(sections: FormSection[], input: CreateFarmInput): void {
  const values: Partial<Record<LockedFormField, string>> = {
    [LockedFormField.USDA_FARM_ID]: input.usda_farm_id,
    [LockedFormField.FARM_NAME]: input.farm_name,
    [LockedFormField.FARM_ADDRESS]: input.farm_address,
    [LockedFormField.COUNTY]: input.county,
    [LockedFormField.PRIMARY_PHONE]: input.primary_phone,
    [LockedFormField.PRIMARY_EMAIL]: input.primary_email,
  };
  const missing = allQuestions(sections).filter(
    ({ required, lockedField }) =>
      required && lockedField && lockedField in values && !values[lockedField]?.trim()
  );
  if (missing.length > 0) {
    throw new UserInputError(`Please answer: ${missing.map((q) => q.label).join(', ')}`);
  }
}

/** Copies the answers that back farm fields onto those fields. Checkbox fields store option labels. */
export function legacyFarmFields(sections: FormSection[], answers: FormAnswers): LegacyFarmFields {
  const questions = allQuestions(sections);
  const labelsOf = (id: string) => {
    const value = answers[id];
    const options = questions.find((question) => question.id === id)?.options ?? [];
    if (Array.isArray(value)) {
      return value.map((optionId) => options.find((o) => o.id === optionId)?.label ?? optionId);
    }
    return isEmptyAnswer(value) ? [] : [String(value)];
  };
  // Admins can change a question's answer type, so a text field may get choices or a number.
  const textOf = (id: string) => labelsOf(id).join(', ') || null;

  const social_media: Record<string, string> = {};
  for (const [questionId, key] of Object.entries(SOCIAL_QUESTIONS)) {
    const value = textOf(questionId);
    if (value) social_media[key] = value;
  }

  // A form published before the rename still offers "CSA Farms"; the farm gets the new name.
  const fieldLabelsOf = (id: string) =>
    id === 'location_type'
      ? [
          ...new Set(
            labelsOf(id).map((label) => (label === OLD_CSA_LOCATION ? CSA_LOCATION : label))
          ),
        ]
      : labelsOf(id);

  return {
    ...(Object.fromEntries(CHECKBOX_FIELDS.map((id) => [id, fieldLabelsOf(id)])) as Record<
      (typeof CHECKBOX_FIELDS)[number],
      string[]
    >),
    ...(Object.fromEntries(TEXT_FIELDS.map((id) => [id, textOf(id)])) as Record<
      (typeof TEXT_FIELDS)[number],
      string | null
    >),
    social_media,
  };
}

/** Rebuilds the answers of a farm created before form versions, from its own fields. */
export function answersFromLegacyFields(farm: {
  [field: string]: unknown;
  social_media?: Record<string, unknown> | null;
}): FormAnswers {
  const answers: FormAnswers = {};
  for (const id of [...CHECKBOX_FIELDS, ...TEXT_FIELDS]) {
    const value = farm[id] as FormAnswerValue | undefined;
    if (!isEmptyAnswer(value)) answers[id] = value!;
  }
  for (const [questionId, key] of Object.entries(SOCIAL_QUESTIONS)) {
    const value = farm.social_media?.[key];
    if (typeof value === 'string' && value) answers[questionId] = value;
  }
  return answers;
}
