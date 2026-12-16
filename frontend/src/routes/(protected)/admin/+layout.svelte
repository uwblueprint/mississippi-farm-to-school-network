<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { onAuthStateChanged } from 'firebase/auth';

	import Sidebar from '$lib/components/Sidebar.svelte';
	import Spinner from '$lib/components/Spinner.svelte';
	import ToastHost from '$lib/components/ToastHost.svelte';
	import { getDisplayName, resolveUserRole } from '$lib/auth';
	import { ADMIN_NAV_ITEMS } from '$lib/constants/nav';
	import { getFirebaseAuth } from '$lib/firebase';
	import { loadProfile, profile, profileFullName } from '$lib/state/profile.svelte';
	import { sidebar } from '$lib/state/sidebar.svelte';
	import '$lib/styles/admin/admin.css';

	let { children } = $props();

	let isAdmin = $state(false);
	let fallbackName = $state('');
	const adminName = $derived(profileFullName(profile.current) || fallbackName);

	// The parent (protected) layout already enforces sign-in and email verification; this
	// layout narrows access to admins so farmers cannot reach the dashboard by URL.
	onMount(() => {
		const auth = getFirebaseAuth();

		return onAuthStateChanged(auth, async (user) => {
			if (!user) {
				goto('/login');
				return;
			}

			if ((await resolveUserRole(user)) !== 'ADMIN') {
				goto('/farmer');
				return;
			}

			fallbackName = getDisplayName(user);
			isAdmin = true;
			loadProfile().catch(() => {});
		});
	});
</script>

<!-- The sidebar shows right away; only the content area waits on the role check. -->
<div class="admin-shell" style:--admin-sidebar-width={sidebar.width}>
	<Sidebar
		items={ADMIN_NAV_ITEMS}
		profileName={adminName}
		profileRole="Admin"
		profileHref="/admin/settings"
	/>
	{#if isAdmin}
		{@render children()}
	{:else}
		<div class="admin-shell__loading">
			<Spinner />
		</div>
	{/if}
</div>
{#if isAdmin}
	<ToastHost />
{/if}

<style>
	.admin-shell__loading {
		flex: 1;
		min-width: 0;
	}
</style>
