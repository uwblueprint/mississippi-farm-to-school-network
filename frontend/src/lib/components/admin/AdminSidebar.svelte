<script lang="ts">
	import { page } from '$app/state';
	import ProfileMenu from '$lib/components/ProfileMenu.svelte';
	import mfsnLogo from '$lib/assets/mfsnLogo.png';

	interface Props {
		adminName: string;
	}

	let { adminName }: Props = $props();

	const NAV_ITEMS = [
		{ href: '/admin', label: 'Pending Requests' },
		{ href: '/admin/farms', label: 'Farms' },
		{ href: '/admin/archived', label: 'Archived & Changes Requested' },
		{ href: '/admin/analytics', label: 'Analytics' },
		{ href: '/admin/announcements', label: 'Manage Announcements' },
		{ href: '/admin/form', label: 'Farmer Form' }
	];

	function isCurrent(href: string): boolean {
		return href === '/admin' ? page.url.pathname === '/admin' : page.url.pathname.startsWith(href);
	}
</script>

<aside class="admin-sidebar">
	<div class="admin-sidebar__top">
		<a class="admin-sidebar__home" href="/farms" aria-label="Go to the farm map">
			<img class="admin-sidebar__logo" src={mfsnLogo} alt="" />
		</a>
		<hr class="admin-sidebar__divider" />
		<nav class="admin-sidebar__nav" aria-label="Admin">
			{#each NAV_ITEMS as item (item.href)}
				<a
					class="admin-sidebar__link"
					href={item.href}
					aria-current={isCurrent(item.href) ? 'page' : undefined}
				>
					{item.label}
				</a>
			{/each}
		</nav>
	</div>

	<div class="admin-sidebar__bottom">
		<hr class="admin-sidebar__divider" />
		<ProfileMenu name={adminName} role="Admin" profileHref="/admin/settings" />
	</div>
</aside>
