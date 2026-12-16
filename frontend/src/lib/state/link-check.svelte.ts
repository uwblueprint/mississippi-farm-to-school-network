import { gqlClient } from '$lib/graphqlClient';

/**
 * 'http': the link only loads with http://, which the farmer left out (we'd save https://).
 * 'unchecked': we couldn't ask the backend, so we know nothing about the link.
 */
export type LinkStatus = 'checking' | 'ok' | 'http' | 'failed' | 'unchecked';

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
		// Only skip a link that is being checked or loads. Others are checked again, in case
		// the site or our connection was briefly down.
		const previous = this.#checks[id];
		const settled = previous?.status === 'checking' || previous?.status === 'ok';
		if (!url || (previous?.value === url && settled)) return;
		this.#checks[id] = { value: url, status: 'checking' };
		let status: LinkStatus;
		try {
			// The link that loaded, or null.
			const { checkUrl } = await gqlClient<{ checkUrl: string | null }>(CHECK_URL, { url });
			const typedProtocol = /^https?:\/\//i.test(url);
			if (!checkUrl) status = 'failed';
			else if (!typedProtocol && checkUrl.startsWith('http:')) status = 'http';
			else status = 'ok';
		} catch {
			// We couldn't ask (offline, too many checks, signed out): that says nothing about
			// the link, so say so instead of warning about it.
			status = 'unchecked';
		}
		// Ignore the answer if the link was changed and checked again meanwhile.
		if (this.#checks[id]?.value === url) this.#checks[id] = { value: url, status };
	}
}
