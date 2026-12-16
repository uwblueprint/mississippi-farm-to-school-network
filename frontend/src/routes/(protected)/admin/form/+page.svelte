<script lang="ts">
	import { onMount } from 'svelte';
	import { gqlClient } from '$lib/graphqlClient';
	import { showToast } from '$lib/state/toast.svelte';
	import type {
		FormQuestion,
		FormQuestionType,
		FormSection,
		FormVersion,
		LockedFormField
	} from '$lib/types/form';
	import {
		FORM_VERSION_FIELDS,
		PUBLISHED_FORM_QUERY,
		DEFAULT_PLACEHOLDERS,
		allQuestions,
		isPhotosSection,
		photosLast,
		placeholderFor
	} from '$lib/utils/form-answers';

	const SAVE_FORM_MUTATION = `
		mutation SaveForm($baseVersionId: ID!, $sections: [FormSectionInput!]!) {
			saveForm(baseVersionId: $baseVersionId, sections: $sections) {${FORM_VERSION_FIELDS}
			}
		}
	`;

	const TYPE_LABELS: Record<Exclude<FormQuestionType, 'LOCKED'>, string> = {
		TEXT: 'Short text',
		TEXTAREA: 'Long text',
		NUMBER: 'Whole number',
		URL: 'Link',
		CHECKBOX: 'Checkboxes'
	};

	// Every farm needs these (its name, map pin and approval emails). Matches ESSENTIAL_FIELDS
	// in backend/constants/defaultForm.ts.
	const ESSENTIAL_FIELDS: LockedFormField[] = ['FARM_NAME', 'FARM_ADDRESS', 'PRIMARY_EMAIL'];

	/** Built-in questions that can be removed, so they can also be added back. */
	const REMOVABLE_FIELDS: {
		lockedField: LockedFormField;
		label: string;
		placeholder: string | null;
		section: string;
	}[] = [
		{
			lockedField: 'USDA_FARM_ID',
			label: 'Farm Number',
			placeholder: 'e.g. 32486126374',
			section: 'farm_basics'
		},
		{
			lockedField: 'COUNTY',
			label: 'County',
			placeholder: 'Start typing your county',
			section: 'farm_basics'
		},
		{
			lockedField: 'PRIMARY_PHONE',
			label: 'Phone Number',
			placeholder: '10 digit number',
			section: 'primary_contact'
		},
		{ lockedField: 'PHOTOS', label: 'Photos', placeholder: null, section: 'photos' }
	];

	let published = $state<FormVersion | null>(null);
	let sections = $state<FormSection[]>([]);
	let error = $state<string | null>(null);
	let saving = $state(false);
	let selectedId = $state<string | null>(null);

	const publishedIds = $derived(new Set(published ? allQuestions(published).map((q) => q.id) : []));
	const questions = $derived(sections.flatMap((section) => section.questions));
	const removedFields = $derived(
		REMOVABLE_FIELDS.filter((f) => !questions.some((q) => q.lockedField === f.lockedField))
	);
	const selected = $derived(questions.find((question) => question.id === selectedId) ?? null);
	// Compared in the order the page shows: a version saved before Photos was kept last
	// isn't an unsaved edit just because it's displayed with Photos last.
	const isDirty = $derived(
		published !== null &&
			JSON.stringify(sections) !== JSON.stringify(photosLast(published.sections))
	);

	onMount(async () => {
		try {
			const { publishedForm } = await gqlClient<{ publishedForm: FormVersion }>(
				PUBLISHED_FORM_QUERY
			);
			published = publishedForm;
			sections = structuredClone(photosLast(publishedForm.sections));
		} catch (err) {
			error = err instanceof Error ? err.message : 'Could not load the form.';
		}
	});

	async function save() {
		if (!published || saving) return;
		saving = true;
		error = null;
		try {
			const { saveForm } = await gqlClient<{ saveForm: FormVersion }>(SAVE_FORM_MUTATION, {
				baseVersionId: published.id,
				sections
			});
			published = saveForm;
			sections = structuredClone(photosLast(saveForm.sections));
			showToast(
				'success',
				'New farms will fill out this version.',
				`Form version ${saveForm.version} published`
			);
		} catch (err) {
			error = err instanceof Error ? err.message : 'Could not save the form.';
		} finally {
			saving = false;
		}
	}

	const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 8)}`;

	/** Refuses (with a message) when another question's condition depends on this question/choice. */
	function usedByCondition(questionId: string, optionId?: string): boolean {
		const dependent = questions.find(
			(q) =>
				q.showIf?.questionId === questionId &&
				(optionId === undefined || q.showIf.optionIds.includes(optionId))
		);
		if (dependent) error = `Can't change this: it decides whether “${dependent.label}” is shown.`;
		return Boolean(dependent);
	}

	function addQuestion(section: FormSection) {
		const id = newId('q');
		section.questions.push({
			id,
			type: 'TEXT',
			label: 'New question',
			required: false,
			placeholder: DEFAULT_PLACEHOLDERS.TEXT,
			helpText: null,
			options: [],
			exclusiveOptionId: null,
			showIf: null,
			lockedField: null
		});
		selectedId = id;
	}

	function addBack({
		lockedField,
		label,
		placeholder,
		section: sectionId
	}: (typeof REMOVABLE_FIELDS)[number]) {
		const id = lockedField.toLowerCase();
		const isPhotos = lockedField === 'PHOTOS';
		const question: FormQuestion = {
			id,
			type: 'LOCKED',
			label,
			required: !isPhotos,
			placeholder,
			helpText: isPhotos ? 'Optional: Upload up to 10 photos of your farm.' : null,
			options: [],
			exclusiveOptionId: null,
			showIf: null,
			lockedField
		};
		const section = sections.find((s) => s.id === sectionId);
		if (section) section.questions.push(question);
		else if (isPhotos)
			sections.push({ id: sectionId, title: 'Optional: Photos', questions: [question] });
		else sections[0].questions.push(question);
		sections = photosLast(sections);
		selectedId = id;
	}

	function removeQuestion(question: FormQuestion) {
		error = null;
		if (usedByCondition(question.id)) return;
		for (const section of sections) {
			section.questions = section.questions.filter((q) => q.id !== question.id);
		}
		if (question.lockedField === 'PHOTOS') {
			sections = sections.filter((section) => section.questions.length > 0);
		}
		selectedId = null;
	}

	const defaultPlaceholders: string[] = Object.values(DEFAULT_PLACEHOLDERS);

	function changeType(question: FormQuestion, select: HTMLSelectElement) {
		const type = select.value as FormQuestionType;
		error = null;
		// Its choices go away, so nothing may depend on them.
		if (question.type === 'CHECKBOX' && usedByCondition(question.id)) {
			select.value = question.type;
			return;
		}
		question.type = type;
		// Swap in the new type's example text, unless the admin wrote their own.
		if (!question.placeholder || defaultPlaceholders.includes(question.placeholder)) {
			question.placeholder =
				type === 'CHECKBOX' || type === 'LOCKED' ? null : DEFAULT_PLACEHOLDERS[type];
		}
		question.exclusiveOptionId = null;
		question.options = type === 'CHECKBOX' ? [{ id: newId('opt'), label: 'Choice 1' }] : [];
	}

	function removeOption(question: FormQuestion, optionId: string) {
		error = null;
		if (question.options.length === 1) {
			error = 'A checkbox question needs at least one choice.';
			return;
		}
		if (usedByCondition(question.id, optionId)) return;
		question.options = question.options.filter((option) => option.id !== optionId);
		if (question.exclusiveOptionId === optionId) question.exclusiveOptionId = null;
	}
</script>

<svelte:head>
	<title>Farmer Form</title>
</svelte:head>

<main class="admin-page form-admin">
	<div class="admin-page__inner">
		<div class="admin-page__header form-admin__header">
			<h1 class="admin-page__title">Farmer Form</h1>
			{#if published}
				<span class="admin-page__count">Version {published.version}</span>
				<button class="btn--primary btn" type="button" onclick={save} disabled={!isDirty || saving}>
					{saving ? 'Saving…' : 'Save'}
				</button>
			{/if}
		</div>

		<p class="form-admin__hint">
			Saving publishes a new version for new farms. Farms already submitted keep their questions.
		</p>

		{#if error}
			<p class="form-admin__error" role="alert">{error}</p>
		{/if}

		{#if published}
			<div class="form-admin__columns">
				<div class="form-admin__list">
					{#each sections as section (section.id)}
						<section class="form-section">
							<h2 class="form-section__title">{section.title}</h2>
							{#each section.questions as question (question.id)}
								<button
									class="question-row"
									class:question-row--selected={question.id === selectedId}
									type="button"
									onclick={() => {
										selectedId = question.id;
										error = null;
									}}
								>
									<span>{question.label}</span>
									<span class="tag">
										{question.type === 'LOCKED'
											? `Built-in${question.required ? ' · Required' : ''}`
											: `${TYPE_LABELS[question.type]}${question.required ? ' · Required' : ''}`}
									</span>
								</button>
							{/each}
							<!-- Photos always stays last on the form, so nothing is added below it. -->
							{#if !isPhotosSection(section)}
								<button class="link-btn" type="button" onclick={() => addQuestion(section)}>
									+ Add question
								</button>
							{/if}
						</section>
					{/each}
					{#if removedFields.length > 0}
						<section class="form-section">
							<h2 class="form-section__title">Removed built-in questions</h2>
							{#each removedFields as field (field.lockedField)}
								<button class="link-btn" type="button" onclick={() => addBack(field)}>
									+ Add back {field.label}
								</button>
							{/each}
						</section>
					{/if}
				</div>

				<aside class="form-admin__editor" aria-label="Question editor">
					{#if !selected}
						<p class="form-admin__hint">Select a question to edit it.</p>
					{:else}
						{@const question = selected}
						{@const builtIn = question.type === 'LOCKED'}
						{@const essential =
							question.lockedField !== null && ESSENTIAL_FIELDS.includes(question.lockedField)}
						<label class="editor__field">
							<span>Question</span>
							<input class="editor__input" bind:value={question.label} />
						</label>

						{#if !builtIn}
							<label class="editor__field">
								<span>Answer type</span>
								<select
									class="editor__input"
									value={question.type}
									onchange={(e) => changeType(question, e.currentTarget)}
								>
									{#each Object.entries(TYPE_LABELS) as [type, label] (type)}
										<option value={type}>{label}</option>
									{/each}
								</select>
								{#if publishedIds.has(question.id)}
									<small class="form-admin__hint">
										Farms already submitted keep the old type. If the map filters by this question,
										new farms may stop matching its filter.
									</small>
								{/if}
							</label>
						{/if}

						{#if question.type !== 'CHECKBOX' && question.lockedField !== 'PHOTOS'}
							<label class="editor__field">
								<span>Example text</span>
								<input
									class="editor__input"
									placeholder={placeholderFor({ ...question, placeholder: null })}
									value={question.placeholder ?? ''}
									oninput={(e) => (question.placeholder = e.currentTarget.value || null)}
								/>
								<small class="form-admin__hint">
									Shown inside the answer box so farmers know what to enter. Left empty, farmers see
									the example above.
								</small>
							</label>
						{/if}

						<label class="editor__field">
							<span>Help text</span>
							<textarea
								class="editor__input"
								rows="3"
								value={question.helpText ?? ''}
								oninput={(e) => (question.helpText = e.currentTarget.value || null)}
							></textarea>
						</label>

						{#if essential}
							<p class="form-admin__hint">
								Every farm needs this for its name, map pin or approval emails, so it stays on the
								form and required.
							</p>
						{:else if question.lockedField !== 'PHOTOS'}
							<label class="editor__check">
								<input type="checkbox" bind:checked={question.required} />
								Required
							</label>
						{/if}

						{#if question.type === 'CHECKBOX'}
							<fieldset class="editor__field">
								<legend>Choices</legend>
								{#each question.options as option (option.id)}
									<div class="choice-row">
										<input class="editor__input" aria-label="Choice" bind:value={option.label} />
										<button
											class="link-btn link-btn--danger"
											type="button"
											onclick={() => removeOption(question, option.id)}>Remove</button
										>
									</div>
								{/each}
								<button
									class="link-btn"
									type="button"
									onclick={() =>
										question.options.push({
											id: newId('opt'),
											label: `Choice ${question.options.length + 1}`
										})}>+ Add choice</button
								>
							</fieldset>
						{/if}

						{#if !essential}
							<button
								class="link-btn link-btn--danger"
								type="button"
								onclick={() => removeQuestion(question)}
							>
								Remove question
							</button>
						{/if}
					{/if}
				</aside>
			</div>
		{/if}
	</div>
</main>

<style>
	.form-admin {
		color: #131927;
		font-family: 'DM Sans', sans-serif;
	}

	.form-admin__header .btn {
		margin-left: auto;
	}

	.form-admin__hint {
		margin: 0;
		font-size: 0.9375rem;
		color: #666;
	}

	.form-admin__error {
		margin: 0;
		padding: 0.75rem 1rem;
		border-radius: 8px;
		background: #fdece9;
		color: #b42318;
		font-size: 0.875rem;
	}

	.form-admin__columns {
		display: grid;
		grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
		gap: 2rem;
		align-items: start;
	}

	.form-admin__list,
	.form-section,
	.form-admin__editor,
	.editor__field {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.form-admin__list {
		gap: 1.5rem;
	}

	.form-admin__editor {
		position: sticky;
		top: 1.5rem;
		padding: 1.5rem;
		border: 1px solid #d8d8d8;
		border-radius: 12px;
		background: #fafaf8;
	}

	.form-section__title {
		margin: 0;
		font-size: 1.25rem;
		font-weight: 500;
	}

	.question-row {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.75rem 1rem;
		border: 1px solid #d8d8d8;
		border-radius: 8px;
		background: #fff;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}

	.question-row--selected {
		border-color: var(--mfsn-primary);
		box-shadow: 0 0 0 1px var(--mfsn-primary);
	}

	.tag {
		flex-shrink: 0;
		font-size: 0.75rem;
		color: #666;
	}

	.editor__field {
		gap: 0.375rem;
		margin: 0;
		padding: 0;
		border: none;
		font-size: 0.875rem;
		font-weight: 500;
	}

	.editor__input {
		width: 100%;
		box-sizing: border-box;
		padding: 0.5rem 0.75rem;
		border: 1px solid #d8d8d8;
		border-radius: 8px;
		font: inherit;
		font-weight: 400;
	}

	.editor__check {
		display: flex;
		gap: 0.5rem;
		font-size: 0.875rem;
	}

	.choice-row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.btn {
		padding: 0.5rem 1.125rem;
		border: none;
		border-radius: 8px;
		font: inherit;
		font-weight: 500;
		cursor: pointer;
	}

	.btn:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}

	.btn--primary {
		background: var(--mfsn-primary);
		color: #fff;
	}

	.link-btn {
		align-self: flex-start;
		padding: 0;
		border: none;
		background: none;
		font: inherit;
		font-size: 0.875rem;
		font-weight: 500;
		color: var(--mfsn-primary);
		cursor: pointer;
	}

	.link-btn--danger {
		color: #c0341c;
	}
</style>
