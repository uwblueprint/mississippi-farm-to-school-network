<script lang="ts">
	import { page } from '$app/state';
	import mfsnLogo from '$lib/assets/mfsnLogo.png';
	import NavIcon from '$lib/components/NavIcon.svelte';
	import ProfileMenu from '$lib/components/ProfileMenu.svelte';
	import { isNavItemActive, type NavItem } from '$lib/constants/nav';
	import { sidebar } from '$lib/state/sidebar.svelte';

	/** Side navigation shared by the farmer and admin portals. Collapses to icons. */
	interface Props {
		items: NavItem[];
		/** Signed-in user's name shown in the bottom profile block. */
		profileName: string;
		/** Signed-in user's role (Farmer, Admin). */
		profileRole: string;
		/** Page the profile menu's "View profile" opens. */
		profileHref: string;
		/** Signed-in user's headshot URL; omitted -> initial-letter avatar. */
		avatarUrl?: string;
	}

	let { items, profileName, profileRole, profileHref, avatarUrl }: Props = $props();

	const NAV_ID = 'sidebar-nav';
	const toggleLabel = $derived(sidebar.collapsed ? 'Expand menu' : 'Collapse menu');
</script>

<aside class="sidebar" class:sidebar--collapsed={sidebar.collapsed} style:width={sidebar.width}>
	<div class="sidebar__top">
		<div class="sidebar__header">
			<a class="sidebar__logo" href="/farms" aria-label="Go to the farm map">
				<img src={mfsnLogo} alt="" />
			</a>
			<button
				type="button"
				class="sidebar__toggle"
				aria-label={toggleLabel}
				aria-expanded={!sidebar.collapsed}
				aria-controls={NAV_ID}
				title={toggleLabel}
				onclick={sidebar.toggle}
			>
				<NavIcon name="sidebar" />
			</button>
		</div>

		<hr class="sidebar__divider" />

		<nav id={NAV_ID} class="sidebar__nav" aria-label="Main">
			{#each items as item (item.href)}
				{@const active = isNavItemActive(item, page.url.pathname)}
				<a
					href={item.href}
					class="sidebar__link"
					aria-current={active ? 'page' : undefined}
					target={item.external ? '_blank' : undefined}
					rel={item.external ? 'noopener noreferrer' : undefined}
				>
					{#if sidebar.collapsed}
						<NavIcon name={item.icon} />
					{/if}
					<span class="sidebar__label">{item.label}</span>
				</a>
			{/each}
		</nav>
	</div>

	<div class="sidebar__bottom">
		<hr class="sidebar__divider" />
		<div data-onboarding="profile">
			<ProfileMenu
				name={profileName}
				role={profileRole}
				{profileHref}
				{avatarUrl}
				compact={sidebar.collapsed}
			/>
		</div>
	</div>
</aside>

<style>
	.sidebar {
		position: sticky;
		top: 0;
		/* Collapsed, the labels and account menu open over the page, including its fixed
		   action bars (40), but under dialogs (50). */
		z-index: 42;
		display: flex;
		flex-direction: column;
		flex-shrink: 0;
		justify-content: space-between;
		height: 100vh; /* fills viewport so it stays anchored while main content scrolls */
		padding: 1.25rem 1.5rem;
		box-sizing: border-box;
		border-right: 2px solid var(--color-neutral-200, #f5f6f8);
		background: var(--color-neutral-0, #ffffff);
	}

	.sidebar--collapsed {
		padding-inline: 1rem;
	}

	/* groups anchored to the top and bottom (justify-content: space-between) */
	.sidebar__top,
	.sidebar__bottom {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		min-width: 0;
	}

	.sidebar__header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}

	.sidebar--collapsed .sidebar__header {
		flex-direction: column;
	}

	.sidebar__logo img {
		display: block;
		width: 3rem;
		height: 3rem;
		object-fit: contain;
	}

	.sidebar__toggle {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 2.25rem;
		height: 2.25rem;
		padding: 0;
		border: none;
		border-radius: 0.5rem;
		background: transparent;
		color: #696c78;
		cursor: pointer;
	}

	.sidebar__toggle:hover {
		background: var(--color-neutral-200, #f5f6f8);
		color: var(--color-text-primary, #131927);
	}

	.sidebar__divider {
		height: 0;
		margin: 0;
		border: none;
		border-top: 1.5px solid var(--color-neutral-200, #f5f6f8);
	}

	.sidebar__nav {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.sidebar__link {
		position: relative;
		/* Padding rather than a fixed height, so labels that wrap keep the same gaps. */
		padding: 0.21875rem 0;
		color: var(--color-text-primary, #131927);
		font-family: 'DM Sans Variable', 'DM Sans', sans-serif;
		font-size: 1rem;
		font-weight: 400;
		line-height: 1.5rem;
		text-decoration: none;
	}

	.sidebar__link:hover {
		color: #455d32;
	}

	.sidebar__link[aria-current='page'] {
		color: var(--color-text-primary, #131927);
		font-weight: 700;
	}

	.sidebar__toggle:focus-visible,
	.sidebar__link:focus-visible {
		outline: 2px solid var(--mfsn-primary, #587244);
		outline-offset: 2px;
	}

	.sidebar--collapsed .sidebar__nav {
		align-items: center;
		gap: 0.5rem;
	}

	.sidebar--collapsed .sidebar__link {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 2.75rem;
		height: 2.75rem;
		padding: 0;
		border-radius: 0.5rem;
	}

	.sidebar--collapsed .sidebar__link:hover {
		background: var(--color-neutral-200, #f5f6f8);
	}

	.sidebar--collapsed .sidebar__link[aria-current='page'] {
		background: var(--mfsn-primary-tint, rgba(88, 114, 68, 0.08));
		color: var(--mfsn-primary, #587244);
	}

	/* Collapsed, the label becomes a tooltip. Opacity (not display) keeps it as the
	   link's name for screen readers. */
	.sidebar--collapsed .sidebar__label {
		position: absolute;
		left: calc(100% + 0.75rem);
		padding: 0.25rem 0.625rem;
		border-radius: 0.375rem;
		background: #131927;
		color: #ffffff;
		font-size: 0.875rem;
		font-weight: 400;
		white-space: nowrap;
		opacity: 0;
		pointer-events: none;
	}

	.sidebar--collapsed .sidebar__link:hover .sidebar__label,
	.sidebar--collapsed .sidebar__link:focus-visible .sidebar__label {
		opacity: 1;
	}
</style>
