import { gqlClient } from '$lib/graphqlClient';

export type LinkStatus = 'checking' | 'ok' | 'failed';

const CHECK_URL = `
	query CheckUrl($url: String!) {
		checkUrl(url: $url)
	}
`;

/**
 * Whether the links typed into a form load, keyed by question id. The browser can't
 * fetch other sites (CORS), so the backend checks them. Only a warning: some real
 * sites block automated checks.
 */
export class LinkChecks {
	#checks = $state<Record<string, { value: string; status: LinkStatus }>>({});

	/** The status for this exact value; null once the farmer has changed the link. */
	statusFor(id: string, value: string): LinkStatus | null {
		const check = this.#checks[id];
		return check && check.value === value.trim() ? check.status : null;
	}

	async check(id: string, value: string): Promise<void> {
		const url = value.trim();
		if (!url || this.#checks[id]?.value === url) return;
		this.#checks[id] = { value: url, status: 'checking' };
		let status: LinkStatus;
		try {
			const data = await gqlClient<{ checkUrl: boolean }>(CHECK_URL, { url });
			status = data.checkUrl ? 'ok' : 'failed';
		} catch {
			// e.g. a private address the backend won't check: still worth a warning.
			status = 'failed';
		}
		// Ignore the answer if the link was changed and checked again meanwhile.
		if (this.#checks[id]?.value === url) this.#checks[id] = { value: url, status };
	}
}
