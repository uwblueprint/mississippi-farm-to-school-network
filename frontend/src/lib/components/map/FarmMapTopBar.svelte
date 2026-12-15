<script lang="ts">
	import { page } from '$app/state';

	const user = $derived(page.data.user);
	// Same destinations as after login: admins to their dashboard, everyone else to /farmer.
	const accountHref = $derived(user?.role?.toUpperCase() === 'ADMIN' ? '/admin' : '/farmer');
</script>

<header class="top-bar">
	<a href="/" class="top-bar__logo">
		<img src="/images/mfsnLogo.svg" alt="Mississippi Farm to School Network" />
	</a>
	<nav class="top-bar__actions">
		{#if user}
			<a class="farm-map__create-farm top-bar__farmer" href={accountHref}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<circle cx="12" cy="8" r="4" />
					<path d="M4 21a8 8 0 0 1 16 0" />
				</svg>
				My account
			</a>
		{:else}
			<a class="top-bar__login" href="/login">Log in</a>
			<a class="farm-map__create-farm top-bar__farmer" href="/login?redirectTo=/new-farm">
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M3 10.5 12 4l9 6.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
					<path d="M9 21v-6h6v6" />
				</svg>
				I'm a farmer
			</a>
		{/if}
	</nav>
</header>

<style>
	.top-bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.625rem 1.5rem;
		border-bottom: 1px solid #e5e7eb;
		background: #fff;
		font-family: 'DM Sans', sans-serif;
	}

	.top-bar__logo img {
		display: block;
		width: 2.5rem;
		height: 2.5rem;
	}

	.top-bar__actions {
		display: flex;
		align-items: center;
		gap: 1.25rem;
	}

	.top-bar__login {
		font-size: 0.875rem;
		font-weight: 500;
		color: #131927;
		text-decoration: none;
	}

	.top-bar__login:hover {
		text-decoration: underline;
	}

	.top-bar__farmer {
		gap: 0.4rem;
		border-radius: 0.625rem;
	}

	.top-bar__farmer svg {
		width: 16px;
		height: 16px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	@media (width < 48rem) {
		.top-bar {
			padding: calc(env(safe-area-inset-top) + 0.5rem) 0.75rem 0.5rem;
		}

		.top-bar__logo img {
			width: 2.25rem;
			height: 2.25rem;
		}

		.top-bar__actions {
			gap: 1rem;
		}
	}
</style>
