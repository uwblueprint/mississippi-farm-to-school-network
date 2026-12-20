/** The map's one-question visitor survey. Values match the backend's VisitorSurveyAnswer enum. */

export const VISITOR_SURVEY_QUESTION = 'How are you using the Mississippi Farm Fresh Map?';

export const VISITOR_SURVEY_OPTIONS = [
	{ value: 'EDUCATOR', label: 'Educator' },
	{ value: 'FARMER', label: 'Farmer' },
	{ value: 'CHILD_NUTRITION_PROFESSIONAL', label: 'Child nutrition professional' },
	{ value: 'COMMUNITY_PARTNER', label: 'Community partner' },
	{ value: 'EARLY_CHILDCARE_PROFESSIONAL', label: 'Early childcare professional' },
	{ value: 'OTHER', label: 'Other' }
] as const;

export type VisitorSurveyAnswer = (typeof VISITOR_SURVEY_OPTIONS)[number]['value'];

export function isVisitorSurveyAnswer(value: unknown): value is VisitorSurveyAnswer {
	return VISITOR_SURVEY_OPTIONS.some((option) => option.value === value);
}
