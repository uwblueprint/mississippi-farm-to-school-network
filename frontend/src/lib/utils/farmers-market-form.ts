import type { FormQuestion, FormVersion, LockedFormField } from '$lib/types/form';

// Mirrors backend/utilities/farmersMarketForm.ts, which enforces the same rules; keep the two in step.

/** A farmers market still needs a name and a map pin, and a way to reach someone. */
const REQUIRED_LOCKED_FIELDS: ReadonlySet<LockedFormField> = new Set([
	'FARM_NAME',
	'FARM_ADDRESS',
	'COUNTY',
	'PRIMARY_PHONE'
]);
const REQUIRED_QUESTION_IDS: ReadonlySet<string> = new Set(['primary_contact_name']);

/** The location type that puts the Farmers Market tag on the map. */
export const FARMERS_MARKET_LOCATION_TYPE = 'Farmers Market';

function keepsRequired(question: FormQuestion): boolean {
	return question.lockedField
		? REQUIRED_LOCKED_FIELDS.has(question.lockedField)
		: REQUIRED_QUESTION_IDS.has(question.id);
}

/** Names that keep their "Farm": the Farm to School program and the Farm Fresh Map. */
const KEEP_FARM = String.raw`(?![\s-]+to[\s-]+school)(?!\s+fresh\s+map)`;
const CAPITAL_FARM = new RegExp(String.raw`\bFarm\b${KEEP_FARM}`, 'gi');

/** "Farm Name" → "Farmers Market Name", "your farm" → "your farmers market". */
function marketWording(text: string): string {
	return text.replace(CAPITAL_FARM, (word) =>
		word === 'Farm' ? 'Farmers Market' : word === 'farm' ? 'farmers market' : word
	);
}

/**
 * The form as an admin fills it in for a farmers market: no farm number, worded for a
 * market, and only the basic contact questions stay required (if the form requires
 * them at all). Choice labels are left alone; they're stored on the farm as they are.
 */
export function farmersMarketForm(form: FormVersion): FormVersion {
	return {
		...form,
		sections: form.sections.map((section) => ({
			...section,
			title: marketWording(section.title),
			questions: section.questions
				.filter((question) => question.lockedField !== 'USDA_FARM_ID')
				.map((question) => ({
					...question,
					label: marketWording(question.label),
					placeholder: question.placeholder && marketWording(question.placeholder),
					helpText: question.helpText && marketWording(question.helpText),
					required: question.required && keepsRequired(question)
				}))
		}))
	};
}
