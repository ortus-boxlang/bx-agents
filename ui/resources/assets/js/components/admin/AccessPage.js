import { tokenActions } from "../../utils/tokens.js";

/**
 * The Access page (admin): every access token for the API, with whose it is, and making one that belongs to nobody
 * (GET/POST /tokens, POST /tokens/revoke).
 *
 * @returns {object} Alpine component state and actions
 */
export function accessPage() {
	return {
		...tokenActions( "/tokens" ),

		/** Loads the tokens, where this server keeps them. */
		async init() {
			await this.$store.session.loaded();
			if ( this.$store.session.can( "tokens" ) ) {
				await this.loadTokens();
			} else {
				this.loading = false;
			}
		}
	};
}
