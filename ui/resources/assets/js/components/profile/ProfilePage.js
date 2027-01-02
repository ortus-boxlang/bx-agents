import { tokenActions } from "../../utils/tokens.js";

/**
 * My profile: the name shown, the password and the person's own tokens (GET /account, POST /account/update and
 * /account/password, and /account/tokens).
 *
 * @returns {object} Alpine component state and actions
 */
export function profilePage() {
	return {
		...tokenActions( "/account/tokens" ),
		/** @type {string} The name to show */
		displayName    : "",
		/** @type {boolean} True while the name is saved */
		savingName     : false,
		/** @type {{ now: string, next: string, again: string }} The password form */
		password       : { now: "", next: "", again: "" },
		/** @type {boolean} True while the password is saved */
		savingPassword : false,
		/** @type {string} Why the password was not changed */
		problem        : "",

		/** Loads the account and its tokens. */
		async init() {
			this.loadTokens();
			const result = await this.$api.get( "/account" );
			if ( result.ok ) {
				this.displayName = result.data.user.displayName;
			} else {
				this.$toast.error( result.error );
			}
		},

		/** Saves the name, and shows it in the header. */
		async saveName() {
			this.savingName = true;
			const result = await this.$api.post( "/account/update", { displayName: this.displayName.trim() } );
			this.savingName = false;
			if ( !result.ok ) {
				this.$toast.error( result.error );
				return;
			}
			const user = result.data.user;
			this.displayName = user.displayName;
			const shown = document.getElementById( "whoAmI" );
			if ( shown ) {
				shown.textContent = user.displayName || user.username;
			}
			this.$toast.success( "Saved." );
		},

		/** Changes the password. */
		async savePassword() {
			if ( this.password.next !== this.password.again ) {
				this.problem = "The two new passwords are not the same.";
				return;
			}
			this.savingPassword = true;
			const result = await this.$api.post( "/account/password", { current: this.password.now, next: this.password.next } );
			this.savingPassword = false;
			this.problem = result.ok ? "" : result.error;
			if ( result.ok ) {
				this.password = { now: "", next: "", again: "" };
				this.$toast.success( "Changed. You are signed out everywhere else." );
			}
		},

		/** Revokes every token of the person, once they agree. */
		async revokeAll() {
			if ( !await this.$confirm( { title: "Revoke all your tokens?", body: "Anything that uses one stops working at once.", yes: "Revoke all", danger: true } ) ) {
				return;
			}
			const result = await this.$api.post( "/account/tokens/revoke-all" );
			if ( result.ok ) {
				this.$toast.success( "Revoked " + this.$fmt.countLabel( result.data.revoked, "token" ) + "." );
			} else {
				this.$toast.error( result.error );
			}
			await this.loadTokens();
		}
	};
}
