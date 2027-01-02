/**
 * What a page with access tokens does: reads them, makes one (shown once) and revokes. The Access page spreads it over every
 * token (/tokens), the profile over the person's own (/account/tokens). The markup is the _components/app/tokens partial.
 *
 * @param {string} path Where the tokens are in the agent API
 * @returns {object} Alpine component state and actions
 */
export function tokenActions( path ) {
	return {
		/** @type {Array<{ name: string, owner: string, scope: string, status: string, lastUsedAt: string, expiresAt: string }>} The tokens */
		tokens    : [],
		/** @type {boolean} True until the tokens answered */
		loading   : true,
		/** @type {string} Why the tokens could not be read */
		failed    : "",
		/** @type {boolean} True when this person may make one here */
		canMake   : false,
		/** @type {{ name: string, scope: string, expires: string }} The new token form */
		tokenForm : { name: "", scope: "chat", expires: "" },
		/** @type {boolean} True while a token is being made */
		making    : false,
		/** @type {{ name: string, token: string } | null} A token just made: shown once */
		made      : null,

		/** Reads the tokens. */
		async loadTokens() {
			const result = await this.$api.get( path );
			this.loading = false;
			this.failed = result.ok ? "" : "Could not load the tokens.";
			this.tokens = result.ok ? result.data.tokens || [] : [];
			this.canMake = result.ok && result.data.canCreate !== false;
		},

		/** Makes a token and shows it once. */
		async makeToken() {
			this.making = true;
			const result = await this.$api.post( path, { name: this.tokenForm.name.trim(), scope: this.tokenForm.scope, expires: this.tokenForm.expires.trim() } );
			this.making = false;
			if ( !result.ok ) {
				this.$toast.error( result.error || "Could not create the token." );
				return;
			}
			this.made = { name: result.data.name, token: result.data.token };
			this.tokenForm = { name: "", scope: "chat", expires: "" };
			this.$toast.success( "Created " + result.data.name + "." );
			await this.loadTokens();
		},

		/** Copies the token just made. */
		async copyToken() {
			try {
				await navigator.clipboard.writeText( this.made.token );
				this.$toast.success( "Copied." );
			} catch {
				this.$toast.error( "Could not copy. Select the token and copy it." );
			}
		},

		/**
		 * Revokes a token, once the person agrees.
		 *
		 * @param {{ name: string, owner?: string }} token The token
		 */
		async revokeToken( token ) {
			const yes = await this.$confirm( { title: "Revoke " + token.name + "?", body: "Anything that uses it stops working at once.", yes: "Revoke", danger: true } );
			if ( !yes ) {
				return;
			}
			const result = await this.$api.post( path + "/revoke", { name: token.name, owner: token.owner || "" } );
			if ( result.ok ) {
				this.$toast.success( "Revoked " + token.name + "." );
			} else {
				this.$toast.error( result.error || "Could not revoke the token." );
			}
			await this.loadTokens();
		},

		/**
		 * @param {{ expiresAt?: string, lastUsedAt?: string }} token A token
		 * @returns {string} "until 2027-02-16, used 2026-11-18"
		 */
		tokenUse( token ) {
			return ( token.expiresAt ? "until " + this.$fmt.dayText( token.expiresAt ) + ", " : "" )
				+ ( token.lastUsedAt ? "used " + this.$fmt.dayText( token.lastUsedAt ) : "never used" );
		}
	};
}
