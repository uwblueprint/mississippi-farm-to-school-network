<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Sidebar from '$lib/components/Sidebar.svelte';
	import FarmerMobileHeader from '$lib/components/FarmerMobileHeader.svelte';
	import Spinner from '$lib/components/Spinner.svelte';
	import ToastHost from '$lib/components/ToastHost.svelte';
	import { resolveUserRole } from '$lib/auth';
	import { ADMIN_NAV_ITEMS, FARMER_NAV_ITEMS } from '$lib/constants/nav';
	import { session } from '$lib/state/session.svelte';
	import { loadProfile, profile, profileFullName, roleLabel } from '$lib/state/profile.svelte';

	let { children } = $props();

	// The (protected) gate guarantees a signed-in user by the time this renders;
	// surface their identity in the sidebar profile block.
	let fallbackName = $state('Farmer');
	const profileName = $derived(
		profileFullName(profile.current) || profile.current?.email || fallbackName
	);
	const profileRole = $derived(profile.current ? roleLabel(profile.current.role) : 'Farmer');

	// Admins belong in the admin panel, except on a farm's edit page: they edit farms
	// on the same page as farmers.
	let isAdmin = $state(false);
	$effect(() => {
		if (isAdmin && !page.route.id?.endsWith('/farms/[id]/edit')) {
			goto('/admin', { replaceState: true });
		}
	});

	// Runs once the (protected) layout has confirmed the user.
	$effect(() => {
		const user = session.user;
		if (!user) return;

		untrack(() => {
			fallbackName = user.displayName || user.email || 'Farmer';
			loadProfile().catch(() => {});
			resolveUserRole(user)
				.then((role) => {
					isAdmin = role === 'ADMIN';
				})
				.catch(() => {});
		});
	});
</script>

<!-- Both navs are always rendered; CSS picks one at the md breakpoint (768px)
     so nothing re-mounts on resize. -->
<FarmerMobileHeader {profileName} {profileRole} />
<div class="dashboard">
	<div class="dashboard__sidebar">
		<Sidebar
			items={isAdmin ? ADMIN_NAV_ITEMS : FARMER_NAV_ITEMS}
			{profileName}
			{profileRole}
			profileHref={isAdmin ? '/admin/settings' : '/farmer/settings'}
		/>
	</div>
	<main class="dashboard__main">
		{#if session.user}
			{@render children()}
		{:else}
			<Spinner />
		{/if}
	</main>
</div>
<ToastHost />

<style>
	.dashboard {
		display: flex;
		align-items: flex-start;
		min-height: 100vh;
		/* The farmer pages are designed on white; the global body background is
		   #f5f5f5 (from main's flows), so paint this subtree explicitly. */
		background: var(--mfsn-surface, #ffffff);
	}

	/* display: contents keeps the sidebar a direct flex child of .dashboard, so
	   its position: sticky behaves exactly as before on desktop. */
	.dashboard__sidebar {
		display: contents;
	}

	.dashboard__main {
		flex: 1;
		min-width: 0;
		/* establishes the sizing context for the cqi-based fluid spacing inside */
		container-type: inline-size;
	}

	/* Below md: hide the persistent sidebar and clear the fixed mobile header
	   (56px, see FarmerMobileHeader). */
	@media (max-width: 767px) {
		.dashboard {
			display: block;
		}

		.dashboard__sidebar {
			display: none;
		}

		.dashboard__main {
			padding-top: calc(56px + env(safe-area-inset-top));
		}
	}
</style>
