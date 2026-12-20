<script lang="ts">
	import {
		VISITOR_SURVEY_OPTIONS,
		VISITOR_SURVEY_QUESTION,
		type VisitorSurveyAnswer
	} from '$lib/utils/visitor-survey';

	interface Props {
		/** card: floats over the map (desktop). dropdown: slides down over the results list (phones). */
		variant: 'card' | 'dropdown';
		/** After an answer, shows a thank-you in place of the question. */
		thanked?: boolean;
		onAnswer: (answer: VisitorSurveyAnswer) => void;
		onDismiss: () => void;
	}

	let { variant, thanked = false, onAnswer, onDismiss }: Props = $props();

	let section = $state<HTMLElement | null>(null);

	// Not a dialog, so it never takes focus; Escape only closes it while focus is inside,
	// leaving Escape on the rest of the page (filter menus, search) alone.
	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && section?.contains(document.activeElement)) onDismiss();
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<section
	bind:this={section}
	class="survey survey--{variant}"
	aria-labelledby="visitor-survey-title"
>
	{#if thanked}
		<p class="survey__thanks">
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
			Thanks for letting us know!
		</p>
	{:else}
		<div class="survey__header">
			<h2 id="visitor-survey-title" class="survey__title">{VISITOR_SURVEY_QUESTION}</h2>
			<button type="button" class="survey__close" aria-label="Close survey" onclick={onDismiss}>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
			</button>
		</div>
		<div class="survey__options" role="group" aria-labelledby="visitor-survey-title">
			{#each VISITOR_SURVEY_OPTIONS as option (option.value)}
				<button type="button" class="survey__option" onclick={() => onAnswer(option.value)}>
					{option.label}
				</button>
			{/each}
		</div>
	{/if}
	<!-- Kept mounted so screen readers announce the thank-you when it appears. -->
	<span class="survey__sr-only" aria-live="polite"
		>{thanked ? 'Thanks for letting us know!' : ''}</span
	>
</section>

<style>
	.survey {
		box-sizing: border-box;
		padding: 0.875rem 1rem 1rem;
		background: #fff;
		color: #131927;
		font-family: 'DM Sans', sans-serif;
		box-shadow: 0 0.5rem 1.5rem rgba(19, 25, 39, 0.18);
	}

	.survey--card {
		position: absolute;
		left: 0.75rem;
		/* Clears the Mapbox logo in the corner. */
		bottom: 2.25rem;
		z-index: 2;
		width: min(20rem, calc(100% - 1.5rem));
		border: 1px solid #d3d5de;
		border-radius: 0.75rem;
		animation: survey-rise 0.25s ease-out;
	}

	/* Overlays the top of the list instead of pushing it down. */
	.survey--dropdown {
		position: absolute;
		top: 0;
		left: 0.5rem;
		right: 0.5rem;
		z-index: 2;
		border: 1px solid #d3d5de;
		border-top: none;
		border-radius: 0 0 0.75rem 0.75rem;
		animation: survey-drop 0.25s cubic-bezier(0.32, 0.72, 0, 1);
	}

	@keyframes survey-rise {
		from {
			opacity: 0;
			transform: translateY(0.5rem);
		}
	}

	@keyframes survey-drop {
		from {
			transform: translateY(-100%);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.survey {
			animation: none;
		}
	}

	.survey__header {
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
		margin-bottom: 0.75rem;
	}

	.survey__title {
		flex: 1;
		margin: 0;
		font-size: 0.9375rem;
		font-weight: 600;
		line-height: 1.35;
	}

	.survey__close {
		display: grid;
		place-items: center;
		flex-shrink: 0;
		width: 1.75rem;
		height: 1.75rem;
		margin: -0.25rem -0.375rem 0 0;
		padding: 0;
		border: none;
		border-radius: 999px;
		background: none;
		color: #5b6072;
		cursor: pointer;
	}

	.survey__close:hover {
		background: #f0f1f4;
		color: #131927;
	}

	.survey__close svg,
	.survey__thanks svg {
		width: 1.125rem;
		height: 1.125rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.survey__options {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.survey__option {
		padding: 0.375rem 0.75rem;
		border: 1px solid #d3d5de;
		border-radius: 999px;
		background: #fff;
		color: #131927;
		font: inherit;
		font-size: 0.875rem;
		line-height: 1.3;
		cursor: pointer;
	}

	.survey__option:hover {
		border-color: #587244;
		background: var(--mfsn-primary-tint, #e2e8d9);
	}

	.survey__close:focus-visible,
	.survey__option:focus-visible {
		outline: 2px solid #587244;
		outline-offset: 2px;
	}

	.survey__thanks {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin: 0;
		font-size: 0.9375rem;
		font-weight: 600;
		color: #587244;
	}

	.survey__sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	/* Phones: tighter so it covers less of the list. Answers stay at least 24px tall to
	   remain easy to tap. */
	.survey--dropdown {
		padding: 0.625rem 0.75rem 0.75rem;
	}

	.survey--dropdown .survey__header {
		margin-bottom: 0.5rem;
	}

	.survey--dropdown .survey__title {
		font-size: 0.875rem;
		line-height: 1.3;
	}

	.survey--dropdown .survey__options {
		gap: 0.375rem;
	}

	.survey--dropdown .survey__option {
		padding: 0.25rem 0.5625rem;
		font-size: 0.8125rem;
	}
</style>
