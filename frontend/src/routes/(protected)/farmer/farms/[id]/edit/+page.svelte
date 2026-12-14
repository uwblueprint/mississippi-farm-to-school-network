<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { isHttpError, isRedirect } from '@sveltejs/kit';
	import Spinner from '$lib/components/Spinner.svelte';
	import { loadEditFarm, type EditFarmData } from '$lib/editFarmData';
	import EditFarmPage from './EditFarmPage.svelte';

	let { data } = $props();

	// The page opens immediately; the form area shows the loader until the farm arrives.
	let farm = $state<EditFarmData | null>(null);
	let loadError = $state<string | null>(null);

	function fail(err: unknown) {
		if (isRedirect(err)) {
			goto(err.location, { replaceState: true });
		} else if (isHttpError(err)) {
			loadError = err.body.message;
		} else {
			loadError = err instanceof Error ? err.message : 'Failed to load this farm.';
		}
	}

	// A new promise arrives on first load and when the route reloads (e.g. another farm).
	$effect(() => {
		const pending = data.farm;
		let current = true;
		farm = null;
		loadError = null;
		pending.then(
			(result) => {
				if (current) farm = result;
			},
			(err) => {
				if (current) fail(err);
			}
		);
		return () => {
			current = false;
		};
	});

	// After photo changes: refresh in place (no loader, form state kept). A failed refresh
	// keeps showing the last good data; the action's own error message covers it.
	async function refresh() {
		try {
			farm = await loadEditFarm(page.params.id ?? '');
		} catch {
			// keep the current data
		}
	}
</script>

{#if farm}
	<EditFarmPage data={farm} {refresh} />
{:else if loadError}
	<div class="edit-farm-error">
		<p>{loadError}</p>
		<a href="/farmer/farms">Back to your farms</a>
	</div>
{:else}
	<Spinner />
{/if}

<style>
	.edit-farm-error {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 12px;
		padding: 48px 16px;
		color: #8a8f87;
		text-align: center;
	}

	.edit-farm-error a {
		color: var(--mfsn-primary, #587244);
	}
</style>
