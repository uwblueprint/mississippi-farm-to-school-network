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
	/* The line's height is always reserved: if it appeared when the field lost focus, the
	   form would shift under a click on the control below and the click could miss. */
	.link-check {
		margin: 6px 0 0;
		min-height: 1.4em;
		font-size: 12px;
		line-height: 1.4;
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
