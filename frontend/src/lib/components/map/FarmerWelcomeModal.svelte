<script lang="ts">
	let { onDismiss }: { onDismiss: () => void } = $props();

	let findButton = $state<HTMLButtonElement | null>(null);

	$effect(() => {
		findButton?.focus();
	});
</script>

<svelte:window onkeydown={(event) => event.key === 'Escape' && onDismiss()} />

<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="farmer-welcome-title">
	<button class="backdrop" type="button" aria-label="Close" onclick={onDismiss}></button>

	<div class="panel">
		<h2 id="farmer-welcome-title" class="title">What do you want to do?</h2>

		<div class="choices">
			<button bind:this={findButton} type="button" class="choice" onclick={onDismiss}>
				<span class="choice__icon">
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<circle cx="11" cy="11" r="7" />
						<path d="m20 20-3.5-3.5" />
					</svg>
				</span>
				<span>
					<span class="choice__label">Find a farm</span>
					<span class="choice__hint">Look at farms near me</span>
				</span>
			</button>

			<a class="choice choice--primary" href="/login?redirectTo=/new-farm" onclick={onDismiss}>
				<span class="choice__icon">
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<path d="M3 10.5 12 4l9 6.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
						<path d="M9 21v-6h6v6" />
					</svg>
				</span>
				<span>
					<span class="choice__label">I'm a farmer</span>
					<span class="choice__hint">Add my farm to the map</span>
				</span>
			</a>
		</div>
	</div>
</div>

<style>
	.overlay {
		position: fixed;
		inset: 0;
		z-index: 50;
		display: grid;
		place-items: center;
		padding: 1.5rem;
		font-family: 'DM Sans', sans-serif;
	}

	.backdrop {
		position: fixed;
		inset: 0;
		border: none;
		background: rgba(19, 25, 39, 0.45);
		cursor: default;
	}

	.panel {
		position: relative;
		box-sizing: border-box;
		width: min(36rem, 100%);
		padding: 2rem;
		border-radius: 1rem;
		background: #fff;
		box-shadow: 0 1.5rem 4.375rem rgba(20, 28, 16, 0.28);
	}

	.title {
		margin: 0 0 1.5rem;
		font-size: 1.5rem;
		font-weight: 500;
		text-align: center;
		color: #131927;
	}

	.choices {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 1rem;
	}

	.choice {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.875rem;
		padding: 1.75rem 1rem;
		border: 1.5px solid #d3d5de;
		border-radius: 0.875rem;
		background: #fff;
		color: #131927;
		font: inherit;
		text-align: center;
		text-decoration: none;
		cursor: pointer;
	}

	.choice:hover {
		background: var(--mfsn-primary-tint);
	}

	.choice--primary {
		border-color: #587244;
		background: #587244;
		color: #fff;
	}

	.choice--primary:hover {
		border-color: #4a6339;
		background: #4a6339;
	}

	.choice__icon {
		display: grid;
		place-items: center;
		flex-shrink: 0;
		width: 3rem;
		height: 3rem;
		border-radius: 999px;
		background: #e2e8d9;
		color: #587244;
	}

	.choice--primary .choice__icon {
		background: rgba(255, 255, 255, 0.18);
		color: #fff;
	}

	.choice__icon svg {
		width: 22px;
		height: 22px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.choice__label,
	.choice__hint {
		display: block;
	}

	.choice__label {
		font-size: 1.125rem;
		font-weight: 600;
	}

	.choice__hint {
		margin-top: 0.25rem;
		font-size: 0.875rem;
		opacity: 0.75;
	}

	/* Phones: a bottom sheet with the choices stacked as rows. */
	@media (width < 48rem) {
		.overlay {
			place-items: end stretch;
			padding: 0;
		}

		.panel {
			width: 100%;
			padding: 1.5rem 1rem calc(1.25rem + env(safe-area-inset-bottom));
			border-radius: 1rem 1rem 0 0;
		}

		.title {
			margin-bottom: 1rem;
			font-size: 1.25rem;
		}

		.choices {
			grid-template-columns: 1fr;
			gap: 0.75rem;
		}

		.choice {
			flex-direction: row;
			gap: 1rem;
			padding: 1rem;
			text-align: left;
		}
	}
</style>
