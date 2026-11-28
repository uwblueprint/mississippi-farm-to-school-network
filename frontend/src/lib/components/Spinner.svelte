<script lang="ts">
	// The in-page loader for a section of a screen (a list, a form). It matches the
	// full-screen loader in app.html exactly: same circle, same size, same label.
</script>

<div class="spinner" role="status" aria-live="polite">
	<span class="spinner__wheel" aria-hidden="true"></span>
	<span class="spinner__label">Loading…</span>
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
