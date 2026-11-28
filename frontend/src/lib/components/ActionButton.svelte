<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * Reusable pill/rounded button shared across the dashboard.
	 *
	 * Extracted from the bespoke "Add farm" button so the same language is reused
	 * for Back / Save / Delete on the edit form. Renders as an <a> when `href` is
	 * provided, otherwise a <button> — mirroring the action() pattern in FarmCard.
	 */
	type Variant = 'outline' | 'outline-primary' | 'primary' | 'danger';

	interface Props {
		variant?: Variant;
		/** Render as a link instead of a button. */
		href?: string;
		type?: 'button' | 'submit' | 'reset';
		disabled?: boolean;
		/** Shows the loading circle inside the button (and disables it) while its action runs. */
		loading?: boolean;
		/** Stretch to fill the container width (e.g. the full-width Save). */
		block?: boolean;
		/** 'sm' is the compact header button (Settings Edit / Save Changes). */
		size?: 'md' | 'sm';
		/** Plain-text content; ignored when a children snippet is given. */
		label?: string;
		/** Leading icon (left of the label). */
		iconLeft?: Snippet;
		/** Trailing icon (right of the label). */
		iconRight?: Snippet;
		children?: Snippet;
		class?: string;
		onclick?: (event: MouseEvent) => void;
		[name: string]: unknown;
	}

	let {
		variant = 'outline',
		href,
		type = 'button',
		disabled = false,
		loading = false,
		block = false,
		size = 'md',
		label,
		iconLeft,
		iconRight,
		children,
		class: className = '',
		onclick,
		...rest
	}: Props = $props();

	const classes = $derived(
		[
			'action-btn',
			`action-btn--${variant}`,
			block ? 'action-btn--block' : '',
			size === 'sm' ? 'action-btn--sm' : '',
			className
		]
			.filter(Boolean)
			.join(' ')
	);
</script>

{#snippet inner()}
	{#if loading}
		<span class="action-btn__spinner" aria-hidden="true"></span>
	{/if}
	{#if iconLeft}
		<span class="action-btn__icon">{@render iconLeft()}</span>
	{/if}
	{#if children}
		<span class="action-btn__label">{@render children()}</span>
	{:else if label}
		<span class="action-btn__label">{label}</span>
	{/if}
	{#if iconRight}
		<span class="action-btn__icon">{@render iconRight()}</span>
	{/if}
{/snippet}

{#if href && !disabled}
	<a {href} class={classes} {...rest}>
		{@render inner()}
	</a>
{:else}
	<button
		{type}
		class={classes}
		disabled={disabled || loading}
		aria-busy={loading || undefined}
		{onclick}
		{...rest}
	>
		{@render inner()}
	</button>
{/if}

<style>
	.action-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 4px;
		height: 47px;
		padding: 12px 18px;
		border-radius: 8px;
		box-sizing: border-box;
		font-family: 'DM Sans Variable', 'DM Sans', sans-serif;
		font-size: 16px;
		font-weight: 500;
		line-height: normal;
		text-decoration: none;
		cursor: pointer;
		border: 2px solid transparent;
		background: transparent;
	}

	.action-btn:disabled {
		opacity: 0.7;
		cursor: not-allowed;
	}

	.action-btn__icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
	}

	.action-btn--block {
		width: 100%;
	}

	/* The same loading circle as Spinner.svelte, sized to sit inside a button. */
	.action-btn__spinner {
		flex-shrink: 0;
		width: 18px;
		height: 18px;
		margin-right: 6px;
		box-sizing: border-box;
		border-radius: 50%;
		border: 2.5px solid color-mix(in srgb, currentColor 30%, transparent);
		border-top-color: currentColor;
		animation: action-btn-spin 0.8s linear infinite;
	}

	@keyframes action-btn-spin {
		to {
			transform: rotate(360deg);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.action-btn__spinner {
			animation-duration: 2.4s;
		}
	}

	/* Big full-width Save — CTA/Button 2 */
	.action-btn--primary.action-btn--block {
		font-size: 20px;
		font-weight: 600;
		line-height: 24px;
	}

	/* --- Outline (Add farm, Back) --- */
	.action-btn--outline {
		border-color: #696c78;
		background: #ffffff;
		color: #696c78;
	}

	.action-btn--outline:hover:not(:disabled) {
		background: #f5f6f8;
	}

	/* --- Outline primary (modal "Back") --- */
	.action-btn--outline-primary {
		border-color: var(--mfsn-primary, #587244);
		background: var(--mfsn-surface, #ffffff);
		color: var(--mfsn-primary, #587244);
	}

	.action-btn--outline-primary:hover:not(:disabled) {
		background: var(--mfsn-primary-tint, rgba(88, 114, 68, 0.08));
	}

	/* --- Primary (Save, auth CTAs) --- */
	.action-btn--primary {
		height: 50px;
		border-color: var(--color-primary-button, #587244);
		background: var(--color-primary-button, #587244);
		color: #ffffff;
	}

	.action-btn--primary:hover:not(:disabled) {
		background: color-mix(in srgb, var(--color-primary-button, #587244) 88%, black);
		border-color: color-mix(in srgb, var(--color-primary-button, #587244) 88%, black);
	}

	/* --- Compact header button (Settings) --- */
	.action-btn--sm {
		height: 40px;
		padding: 8px 14px;
		gap: 6px;
		font-size: 14px;
	}

	/* --- Danger (Delete Farm) --- */
	.action-btn--danger {
		width: 100%;
		border: none;
		background: transparent;
		color: #c4341f;
		height: auto;
		padding: 0;
		text-align: center;
		font-size: 20px;
		font-weight: 300;
	}
</style>
