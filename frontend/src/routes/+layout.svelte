<script lang="ts">
	import { onMount } from 'svelte';
	import '../app.css';
	import './layout.css';
	import favicon from '$lib/assets/mfsnLogo.png';
	import { subscribeAuthTokenCookie } from '$lib/auth';
	import { beforeNavigate } from '$app/navigation';
	import { markClientNavigation } from '$lib/loadProgress';

	let { children } = $props();

	onMount(() => {
		return subscribeAuthTokenCookie();
	});

	// Loaders after this point time themselves from when they appear, not from page load.
	beforeNavigate(markClientNavigation);
</script>

<svelte:head><link rel="icon" href={favicon} /></svelte:head>
{@render children()}
