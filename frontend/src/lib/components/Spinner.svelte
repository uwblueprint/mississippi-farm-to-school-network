<script lang="ts">
	// The in-page loader for a section of a screen (a list, a form). It matches the
	// full-screen loader in app.html exactly: same circle, same size, same label, and the
	// same estimated percentage (see loadProgress.ts).
	import { onMount } from 'svelte';
	import { browser } from '$app/environment';
	import { currentPercent, spinnerDestroyed, spinnerMounted } from '$lib/loadProgress';

	// The spinner disappears the moment its content is ready. Nothing is drawn over the
	// content after that. If another spinner takes over (layout loader -> page loader), the
	// count carries on there instead of restarting.

	if (browser) spinnerMounted();
	let percent = $state(browser ? currentPercent() : 0);
	let frame = 0;

	onMount(() => {
		frame = requestAnimationFrame(function tick() {
			percent = currentPercent();
			frame = requestAnimationFrame(tick);
		});
		return () => {
			cancelAnimationFrame(frame);
			spinnerDestroyed();
		};
	});
</script>

<div class="spinner" role="status" aria-live="polite">
	<span class="spinner__wheel" aria-hidden="true"></span>
	<span class="spinner__label"
		>Loading…<span class="spinner__percent" aria-hidden="true">{Math.floor(percent)}%</span></span
	>
</div>

<style>
	.spinner {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 12px;
		padding: 48px 16px;
		width: 100%;
		box-sizing: border-box;
		font-size: 0.9375rem;
		color: #8a8f87;
	}

	.spinner__wheel {
		width: 40px;
		height: 40px;
		box-sizing: border-box;
		border-radius: 50%;
		border: 4px solid #e2e8d9;
		border-top-color: #587244;
		animation: spinner-spin 0.8s linear infinite;
	}

	.spinner__percent {
		display: inline-block;
		min-width: 3ch;
		margin-left: 0.25em;
		text-align: left;
		font-variant-numeric: tabular-nums;
	}

	@keyframes spinner-spin {
		to {
			transform: rotate(360deg);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.spinner__wheel {
			animation-duration: 2.4s;
		}
	}
</style>
