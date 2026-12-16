const STORAGE_KEY = 'sidebar-collapsed';

// Storage can be blocked (or missing on the server) and then throws; start expanded.
function storedCollapsed(): boolean {
	try {
		return localStorage.getItem(STORAGE_KEY) === '1';
	} catch {
		return false;
	}
}

let collapsed = $state(storedCollapsed());

/** Whether the farmer and admin sidebar is collapsed to icons; remembered between visits. */
export const sidebar = {
	get collapsed() {
		return collapsed;
	},
	get width() {
		return collapsed ? '5rem' : '16rem';
	},
	toggle() {
		collapsed = !collapsed;
		try {
			localStorage.setItem(STORAGE_KEY, collapsed ? '1' : '0');
		} catch {
			// can't remember the choice; it still applies until the page reloads
		}
	}
};
