<script lang="ts">
	import { onMount } from 'svelte';
	import '../app.css';
	import './layout.css';
	import favicon from '$lib/assets/mfsnLogo.png';
	import { subscribeAuthTokenCookie } from '$lib/auth';
	import { beforeNavigate, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { markClientNavigation } from '$lib/loadProgress';

	let { children } = $props();

	onMount(() => {
		// The server reads `user` from the token cookie only when page data loads, and
		// signing in or out happens in the browser without a reload. When the two
		// disagree, reload the data so pages like the map's top bar show the right state.
		return subscribeAuthTokenCookie((user) => {
			if (Boolean(user) !== Boolean(page.data.user)) void invalidateAll();
		});
	});

	// Loaders after this point time themselves from when they appear, not from page load.
	beforeNavigate(markClientNavigation);
</script>

<svelte:head><link rel="icon" href={favicon} /></svelte:head>
{@render children()}
