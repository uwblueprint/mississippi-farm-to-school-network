<script lang="ts">
	import type { LinkStatus } from '$lib/state/link-check.svelte';

	let { status }: { status: LinkStatus | null } = $props();

	const MESSAGES: Record<LinkStatus, string> = {
		checking: 'Checking link...',
		ok: 'Link works',
		http: 'This site only opens with http:// at the start, please add it',
		failed: "We couldn't open this link, please double-check it",
		unchecked: "Couldn't check this link right now, try again later"
	};
</script>

<!-- Always rendered so screen readers announce each change. -->
<p class="link-check link-check--{status ?? 'none'}" role="status" aria-live="polite">
	{status ? MESSAGES[status] : ''}
</p>

<style>
	.link-check {
		margin: 6px 0 0;
		font-size: 12px;
	}

	.link-check--none {
		display: none;
	}

	.link-check--checking,
	.link-check--unchecked {
		color: var(--color-text-secondary);
	}

	.link-check--ok {
		color: var(--color-brand-secondary);
	}

	.link-check--http,
	.link-check--failed {
		color: #8a5a00;
	}
</style>
