import type { NavIconName } from '$lib/components/NavIcon.svelte';

export type NavItem = {
	href: string;
	label: string;
	/** Shown instead of the label when the sidebar is collapsed. */
	icon: NavIconName;
	/** Only highlight on an exact path match (e.g. the `/admin` index). */
	exact?: boolean;
	/** Opens in a new tab (e.g. Contact MFSN). */
	external?: boolean;
};

/** Farmer portal nav, shared by the sidebar and the phone dropdown menu. */
export const FARMER_NAV_ITEMS: NavItem[] = [
	{ label: 'Farms', href: '/farmer/farms', icon: 'sprout' },
	{ label: 'Map', href: '/farms', icon: 'map' },
	{
		label: 'Contact MFSN',
		href: 'https://www.mississippifarmtoschool.org/contact',
		icon: 'mail',
		external: true
	}
];

export const ADMIN_NAV_ITEMS: NavItem[] = [
	{ label: 'Pending Requests', href: '/admin', icon: 'inbox', exact: true },
	{ label: 'Farms', href: '/admin/farms', icon: 'sprout' },
	{ label: 'Archived & Changes Requested', href: '/admin/archived', icon: 'archive' },
	{ label: 'Analytics', href: '/admin/analytics', icon: 'chart' },
	{ label: 'Manage Announcements', href: '/admin/announcements', icon: 'megaphone' },
	{ label: 'Farmer Form', href: '/admin/form', icon: 'clipboard' }
];

export function isNavItemActive(item: NavItem, path: string): boolean {
	return path === item.href || (!item.exact && path.startsWith(`${item.href}/`));
}
