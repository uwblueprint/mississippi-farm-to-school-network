<div class="add-farm-card">
	<div>
		<p class="add-farm-card__title">Don't see your farm?</p>
		<p class="add-farm-card__hint">Add it to the map for free.</p>
	</div>
	<a class="farm-map__create-farm" href="/login?redirectTo=/new-farm">Add my farm +</a>
</div>

<style>
	.add-farm-card {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		margin: 1.25rem 2.25rem 0.5rem;
		padding: 1rem 1.25rem;
		border-radius: 1rem;
		background: #f3f6ee;
	}

	.add-farm-card p {
		margin: 0;
	}

	.add-farm-card__title {
		font-weight: 600;
		color: #131927;
	}

	.add-farm-card__hint {
		font-size: 0.875rem;
		color: #696c78;
	}

	/* Mobile layout of /farms (see isMobile in routes/farms/+page.svelte). */
	/* Mobile layout of /farms (isMobile in routes/farms/+page.svelte). */
	@media (width < 48rem), (height < 31.25rem) {
		.add-farm-card {
			margin: 0.875rem 1rem 0.25rem;
		}
	}
</style>
