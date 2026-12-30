import type { FormAnswers, FormAnswerValue, FormQuestion } from '$lib/types/form';

/** Older farms stored combined seasonal labels. The form now asks for each group. */
const LEGACY_SEASONAL: Record<string, string[]> = {
	'Fruits and Vegetables': ['Fruits', 'Vegetables'],
	'Dairy and Eggs': ['Dairy', 'Eggs']
};

export function expandProductCategories(values: string[] | null | undefined): string[] {
	const next: string[] = [];
	for (const value of values ?? []) {
		if (!value || value === 'None of the above') continue;
		const parts = LEGACY_SEASONAL[value];
		if (parts) next.push(...parts);
		else next.push(value);
	}
	return [...new Set(next)];
}

/** Form state key. Meat "Other" and other-products "Other" stay separate. */
export function productNoteKey(group: string, category: string): string {
	return `${group}:${category}`;
}

/** One line per category so each food group keeps its own list. */
export function encodeCategoryDetails(
	group: string,
	categories: string[],
	notes: Record<string, string>
): string {
	return categories
		.map((category) => {
			const value = notes[productNoteKey(group, category)]?.trim() ?? '';
			return value ? `${category}: ${value}` : '';
		})
		.filter(Boolean)
		.join('\n');
}

function joinNotes(...parts: Array<string | undefined>): string {
	return parts.filter((part): part is string => Boolean(part?.trim())).join(', ');
}

export type CategoryDetailOptions = {
	/** Every category the answer can have lines for. Defaults to `categories`. */
	known?: string[];
	/**
	 * Where text outside any category's line goes (an older one-paragraph answer, or
	 * text above the first line). Defaults to the first category; null leaves it out.
	 */
	leadingTo?: string | null;
};

/**
 * Splits a product detail answer into notes per category. "Fruits: apples" starts
 * Fruits' note, and a line naming no category continues the note before it, so no
 * text is lost. With `keepSpaces`, notes aren't trimmed (for a box being typed in).
 */
export function parseCategoryDetails(
	detail: FormAnswerValue | undefined,
	categories: string[],
	{ known = categories, leadingTo = categories[0] ?? null }: CategoryDetailOptions = {},
	keepSpaces = false
): { notes: Record<string, string>; labeled: boolean } {
	const raw = typeof detail === 'string' ? detail : '';
	const notes: Record<string, string> = {};
	const leading: string[] = [];
	let current: string | null = null;
	for (const line of raw.split('\n')) {
		const splitAt = line.indexOf(':');
		const key = splitAt > 0 ? line.slice(0, splitAt).trim() : '';
		if (key && known.includes(key)) {
			const value = line.slice(splitAt + 1);
			const note = keepSpaces ? value.replace(/^ /, '') : value.trim();
			notes[key] = notes[key] ? joinNotes(notes[key], note) : note;
			current = key;
		} else if (line.trim()) {
			if (current) notes[current] = joinNotes(notes[current], line.trim());
			else leading.push(line.trim());
		}
	}
	const labeled = current !== null;
	if (leading.length > 0 && leadingTo) {
		// Shown as typed on the map; joined into one line for a one-line box.
		const text = labeled || keepSpaces ? leading.join(', ') : raw.trim();
		notes[leadingTo] = joinNotes(text, notes[leadingTo]);
	}
	return { notes, labeled };
}

/** Notes per category, for showing a saved answer. See parseCategoryDetails. */
export function decodeCategoryDetails(
	detail: string | null | undefined,
	categories: string[],
	options?: CategoryDetailOptions
): Record<string, string> {
	return parseCategoryDetails(detail, categories, options).notes;
}

const PRODUCE_CATEGORIES = new Set(['Fruits', 'Vegetables', 'Herbs']);
const DAIRY_EGG_CATEGORIES = new Set(['Dairy', 'Eggs']);

export type SeasonalDetailSource = {
	categories: string[];
	detail: string | null | undefined;
	options: CategoryDetailOptions;
};

/**
 * Where a farm's produce notes and dairy/egg notes are. Dairy and eggs have their own
 * field now, but older forms kept every seasonal note in one field: as "Dairy: ..."
 * lines, or as the only notes of a farm with no produce.
 */
export function seasonalDetailSources(farm: {
	seasonal_products: string[] | null | undefined;
	seasonal_products_detail: string | null | undefined;
	dairy_eggs_detail: string | null | undefined;
}): { produce: SeasonalDetailSource; dairyEggs: SeasonalDetailSource } {
	const seasonal = expandProductCategories(farm.seasonal_products);
	const produce = seasonal.filter((category) => PRODUCE_CATEGORIES.has(category));
	const dairyEggs = seasonal.filter((category) => DAIRY_EGG_CATEGORIES.has(category));
	const sharedField = !farm.dairy_eggs_detail?.trim();
	return {
		produce: {
			categories: produce,
			detail: farm.seasonal_products_detail,
			// Dairy lines in the shared field start their own note, not continue Herbs'.
			options: { known: seasonal }
		},
		dairyEggs: sharedField
			? {
					categories: dairyEggs,
					detail: farm.seasonal_products_detail,
					// The shared field's loose text belongs to the produce, if there is any.
					options: { known: seasonal, leadingTo: produce.length ? null : (dairyEggs[0] ?? null) }
				}
			: { categories: dairyEggs, detail: farm.dairy_eggs_detail, options: {} }
	};
}

/**
 * Detail questions that show one box per checked choice (e.g. Fruits, Vegetables,
 * Herbs; Beef, Poultry, Fish) instead of one shared box. The boxes are saved together
 * in the question's single answer, one "Choice: items" line each, under the choice's
 * label (what the farm's own product fields hold, and what the map and admin table
 * match on). Must match PER_CATEGORY_DETAIL_QUESTIONS in the backend's formAnswers.ts.
 */
const PER_CATEGORY_DETAIL_QUESTIONS = new Set([
	'seasonal_products_detail',
	'dairy_eggs_detail',
	'meat_products_detail',
	'other_products_detail'
]);

export function isCategoryDetailQuestion(question: FormQuestion): boolean {
	return PER_CATEGORY_DETAIL_QUESTIONS.has(question.id) && Boolean(question.showIf);
}

const CATEGORY_NOUNS: Record<string, string> = {
	Fruits: 'fruit',
	Vegetables: 'vegetable',
	Herbs: 'herb',
	Dairy: 'dairy product',
	Eggs: 'egg product',
	Beef: 'beef product',
	Poultry: 'poultry product',
	Fish: 'fish or seafood product',
	Honey: 'honey product',
	Mushrooms: 'mushroom',
	Flowers: 'flower',
	'Seedlings & Plants': 'seedling or plant',
	Grains: 'grain',
	'Value-Added Products': 'value-added product'
};

/** "Other" is a choice under both Meat and Other products, so it's named per question. */
const OTHER_NOUNS: Record<string, string> = {
	meat_products_detail: 'other meat product',
	other_products_detail: 'other product'
};

const CATEGORY_EXAMPLES: Record<string, string> = {
	Fruits: 'Example: strawberries, blueberries, watermelon',
	Vegetables: 'Example: tomatoes, zucchini, kale',
	Herbs: 'Example: basil, mint, rosemary',
	Dairy: 'Example: whole milk, cheddar, butter',
	Eggs: 'Example: chicken eggs, duck eggs',
	Beef: 'Example: ground beef, ribeye, brisket',
	Poultry: 'Example: whole chicken, turkey, chicken thighs',
	Fish: 'Example: catfish, shrimp, crawfish',
	Honey: 'Example: wildflower honey, honeycomb',
	Mushrooms: 'Example: shiitake, oyster, lion’s mane',
	Flowers: 'Example: sunflowers, zinnias, bouquets',
	'Seedlings & Plants': 'Example: tomato starts, pepper plants, herb seedlings',
	Grains: 'Example: cornmeal, grits, rice',
	'Value-Added Products': 'Example: jams, pickles, salsa'
};

const OTHER_EXAMPLES: Record<string, string> = {
	meat_products_detail: 'Example: pork chops, goat, lamb',
	other_products_detail: 'Example: pecans, soap, firewood'
};

export type CategoryDetailBox = {
	/** The name the box's line is saved under, e.g. "Fruits". */
	category: string;
	/** The checkbox choice the box sits under. */
	optionId: string;
	label: string;
	placeholder: string;
};

export type CategoryDetailGroup = {
	/** Every category this question can hold notes for, in option order. */
	categories: string[];
	/** The checked ones, which get a box. */
	boxes: CategoryDetailBox[];
};

/** The boxes to show for a per-category detail question, or null for any other question. */
export function categoryDetailGroup(
	question: FormQuestion,
	questions: FormQuestion[],
	answers: FormAnswers
): CategoryDetailGroup | null {
	if (!isCategoryDetailQuestion(question) || !question.showIf) return null;
	const { questionId, optionIds } = question.showIf;
	const source = questions.find((q) => q.id === questionId);
	if (!source) return null;
	const options = source.options.filter(
		(option) => optionIds.length === 0 || optionIds.includes(option.id)
	);
	// A form version from before the split offers "Fruits and Vegetables": it gets a box
	// for each, so the lines match what the map shows for that choice.
	const namesOf = (label: string) => LEGACY_SEASONAL[label] ?? [label];
	const checked = answers[questionId];
	const selected = Array.isArray(checked) ? checked : [];
	return {
		categories: options.flatMap((option) => namesOf(option.label)),
		boxes: options
			.filter((option) => selected.includes(option.id))
			.flatMap((option) =>
				namesOf(option.label).map((name) => ({
					category: name,
					optionId: option.id,
					label: `List each ${
						(name === 'Other' && OTHER_NOUNS[question.id]) ||
						CATEGORY_NOUNS[name] ||
						name.toLowerCase()
					} offered`,
					placeholder:
						(name === 'Other' && OTHER_EXAMPLES[question.id]) || CATEGORY_EXAMPLES[name] || ''
				}))
			)
	};
}

function groupOptions(group: CategoryDetailGroup): CategoryDetailOptions {
	return { known: group.categories, leadingTo: group.boxes[0]?.category ?? null };
}

export function readCategoryNote(
	value: FormAnswerValue | undefined,
	group: CategoryDetailGroup,
	category: string
): string {
	return (
		parseCategoryDetails(value, group.categories, groupOptions(group), true).notes[category] ?? ''
	);
}

/**
 * The question's new answer after one box changes. While the form is open, a choice
 * that's unchecked keeps its note, so checking it again brings the note back.
 */
export function writeCategoryNote(
	value: FormAnswerValue | undefined,
	group: CategoryDetailGroup,
	category: string,
	next: string
): string {
	const { notes } = parseCategoryDetails(value, group.categories, groupOptions(group), true);
	notes[category] = next.replace(/\s*\n\s*/g, ' ');
	return group.categories
		.filter((key) => notes[key]?.trim())
		.map((key) => `${key}: ${notes[key]}`)
		.join('\n');
}

/**
 * The answer to send: one trimmed line per checked box that has a note. An older
 * one-paragraph answer no box was typed in is sent as it is. Must match
 * cleanCategoryDetails in the backend's formAnswers.ts.
 */
export function cleanCategoryAnswer(
	value: FormAnswerValue | undefined,
	group: CategoryDetailGroup
): FormAnswerValue {
	if (typeof value !== 'string') return value ?? null;
	const { notes, labeled } = parseCategoryDetails(value, group.categories, groupOptions(group));
	if (!labeled) return value.trim();
	return group.boxes
		.filter((box) => notes[box.category])
		.map((box) => `${box.category}: ${notes[box.category]}`)
		.join('\n');
}

/**
 * The checked choices' notes, one per choice that has any, for showing a saved answer
 * (e.g. Fruits: apples). Null for an older one-paragraph answer, shown as it is.
 */
export function savedCategoryNotes(
	value: FormAnswerValue | undefined,
	group: CategoryDetailGroup
): Array<{ label: string; note: string }> | null {
	const { notes, labeled } = parseCategoryDetails(value, group.categories, groupOptions(group));
	if (!labeled) return null;
	return group.boxes
		.map((box) => ({ label: box.category, note: notes[box.category] ?? '' }))
		.filter((line) => line.note);
}

export type InlineCategoryDetail = {
	question: FormQuestion;
	group: CategoryDetailGroup;
	box: CategoryDetailBox;
	/** The group's last checked box, which shows the question's error. */
	last: boolean;
};

/**
 * The detail boxes to show directly under a checked choice of `checkbox`: the Fruits
 * box under Fruits, or on an older form, Fruits and Vegetables boxes under "Fruits and
 * Vegetables". Empty when the choice has none.
 */
export function inlineCategoryDetails(
	checkbox: FormQuestion,
	optionId: string,
	questions: FormQuestion[],
	answers: FormAnswers
): InlineCategoryDetail[] {
	for (const question of questions) {
		if (question.showIf?.questionId !== checkbox.id) continue;
		const group = categoryDetailGroup(question, questions, answers);
		if (!group?.boxes.some((box) => box.optionId === optionId)) continue;
		const lastIndex = group.boxes.length - 1;
		return group.boxes
			.map((box, index) => ({ question, group, box, last: index === lastIndex }))
			.filter(({ box }) => box.optionId === optionId);
	}
	return [];
}
