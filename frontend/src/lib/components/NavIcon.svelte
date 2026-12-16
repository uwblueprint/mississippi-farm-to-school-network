<script lang="ts" module>
	/** Outline icons (from lucide) for the portal navigation. */
	const ICON_PATHS = {
		inbox: [
			'M22 12h-6l-2 3h-4l-2-3H2',
			'M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z'
		],
		sprout: [
			'M7 20h10',
			'M10 20c5.5-2.5.8-6.4 3-10',
			'M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z',
			'M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z'
		],
		archive: [
			'M3 3h18a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z',
			'M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8',
			'M10 12h4'
		],
		chart: ['M3 3v16a2 2 0 0 0 2 2h16', 'M8 17v-3', 'M13 17V5', 'M18 17V9'],
		megaphone: ['m3 11 18-5v12L3 14v-3z', 'M11.6 16.8a3 3 0 1 1-5.8-1.6'],
		clipboard: [
			'M9 2h6a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z',
			'M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2',
			'M12 11h4',
			'M12 16h4',
			'M8 11h.01',
			'M8 16h.01'
		],
		map: ['M9 4 3 7v13l6-3 6 3 6-3V4l-6 3-6-3z', 'M9 4v13', 'M15 7v13'],
		mail: [
			'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
			'm22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7'
		],
		sidebar: ['M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z', 'M9 3v18']
	};

	export type NavIconName = keyof typeof ICON_PATHS;
</script>

<script lang="ts">
	let { name }: { name: NavIconName } = $props();
</script>

<svg
	width="22"
	height="22"
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="1.75"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#each ICON_PATHS[name] as d (d)}
		<path {d} />
	{/each}
</svg>
