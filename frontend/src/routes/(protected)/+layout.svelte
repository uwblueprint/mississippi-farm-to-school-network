<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { getFirebaseAuth } from '$lib/firebase';
	import { onAuthStateChanged } from 'firebase/auth';
	import { setSessionUser } from '$lib/state/session.svelte';

	let { children } = $props();

	// Children (the farmer/admin layouts) render immediately so their sidebar shows while
	// this check runs; they gate their own content area on `session.user`.
	onMount(() => {
		const auth = getFirebaseAuth();

		const unsubscribe = onAuthStateChanged(auth, (user) => {
			if (!user) {
				setSessionUser(null);
				goto('/login');
			} else if (!user.emailVerified) {
				setSessionUser(null);
				goto('/verify-email');
			} else {
				setSessionUser(user);
			}
		});

		return unsubscribe;
	});
</script>

{@render children()}
