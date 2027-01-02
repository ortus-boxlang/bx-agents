// what a made-up password is drawn from: no 0, O, 1, l or I, since somebody may have to read it out
const LETTERS = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * @returns {string} A random password of 20 characters
 */
export function randomPassword() {
	// a byte past the last whole run of LETTERS is skipped, so every character is as likely
	const limit = 256 - ( 256 % LETTERS.length );
	let made = "";
	while ( made.length < 20 ) {
		for ( const byte of crypto.getRandomValues( new Uint8Array( 32 ) ) ) {
			if ( byte < limit && made.length < 20 ) {
				made += LETTERS[ byte % LETTERS.length ];
			}
		}
	}
	return made;
}

/**
 * @param {{ active: boolean, locked: boolean, canSignIn: boolean, mustChange: boolean }} user An account
 * @returns {{ label: string, kind: string, why: string }} Its state for a chip
 */
export function stateOf( user ) {
	if ( !user.active ) {
		return { label: "Disabled", kind: "warn", why: "Cannot sign in. Their tokens and routines wait." };
	}
	if ( user.locked ) {
		return { label: "Locked", kind: "warn", why: "Too many wrong passwords. It ends by itself, or unlock it." };
	}
	if ( !user.canSignIn ) {
		return { label: "No password", kind: "warn", why: "Set a new password so they can sign in." };
	}
	if ( user.mustChange ) {
		return { label: "New password", kind: "", why: "They pick their own password when they next sign in." };
	}
	return { label: "Active", kind: "ok", why: "" };
}

/**
 * The Users page (admin): the accounts people sign in with (GET /users, POST /users/add, update, status, password, unlock
 * and delete). Nobody can disable, reset or delete themselves here; the server refuses it too.
 *
 * @returns {object} Alpine component state and actions
 */
export function usersPage() {
	return {
		/** @type {Array<object>} The accounts */
		users    : [],
		/** @type {string} Why the accounts could not be read */
		failed   : "",
		/** @type {string} The username of the person looking */
		me       : "",
		/** @type {boolean} True while the dialog is open */
		formOpen : false,
		/** @type {string} What the dialog is for: add, edit or password */
		kind     : "add",
		/** @type {{ username: string, displayName: string, password: string, admin: boolean }} The dialog's form */
		form     : { username: "", displayName: "", password: "", admin: false },
		/** @type {string} Why the form was not saved */
		problem  : "",
		/** @type {boolean} True while it is saved */
		saving   : false,
		stateOf,

		/** Loads the accounts. */
		init() {
			this.me = this.$el.dataset.me || "";
			// what was typed does not outlive the dialog, a password above all
			this.$watch( "formOpen", open => open || ( this.form.password = "" ) );
			this.load();
		},

		/** Reads the accounts. */
		async load() {
			const result = await this.$api.get( "/users" );
			this.failed = result.ok ? "" : result.error || "Could not load the users.";
			this.users = result.ok ? result.data.users || [] : [];
		},

		/**
		 * @param {{ username: string }} user An account
		 * @returns {boolean} True when it is the person looking
		 */
		isMe( user ) {
			return user.username === this.me;
		},

		/** @returns {string} The heading of the dialog */
		formTitle() {
			return { add: "Add a user", edit: "Edit " + this.form.username, password: "New password for " + this.form.username }[ this.kind ];
		},

		/**
		 * Opens the dialog.
		 *
		 * @param {string} kind add, edit or password
		 * @param {object} [user] The account it is about
		 */
		ask( kind, user = {} ) {
			this.kind = kind;
			this.problem = "";
			this.form = { username: user.username || "", displayName: user.displayName || "", password: "", admin: !!user.admin };
			this.formOpen = true;
		},

		/** Fills in a random password. */
		suggestPassword() {
			this.form.password = randomPassword();
		},

		/** Sends the dialog's form. */
		async save() {
			const { username, displayName, password, admin } = this.form;
			const [
				path,
				body,
				done
			] = {
				add : [
					"/users/add",
					{ username, displayName, password, admin },
					"Added " + username + "."
				],
				edit : [
					"/users/update",
					{ username, displayName, admin },
					"Saved " + username + "."
				],
				password : [
					"/users/password",
					{ username, password },
					username + " has a new password and is signed out."
				]
			}[ this.kind ];
			this.saving = true;
			const result = await this.$api.post( path, body );
			this.saving = false;
			if ( !result.ok ) {
				this.problem = result.error;
				return;
			}
			this.formOpen = false;
			this.$toast.success( done );
			await this.load();
		},

		/**
		 * Lets an account sign in, or stops it once the admin agrees.
		 *
		 * @param {{ username: string, active: boolean }} user The account
		 */
		async setActive( user ) {
			if ( user.active && !await this.$confirm( { title: "Disable " + user.username + "?", body: "They are signed out at once. Their tokens and routines wait until you enable them.", yes: "Disable", danger: true } ) ) {
				return;
			}
			await this.change( "/users/status", { username: user.username, active: !user.active }, user.username + ( user.active ? " is disabled." : " can sign in." ) );
		},

		/** @param {{ username: string }} user The account to let try again */
		async unlock( user ) {
			await this.change( "/users/unlock", { username: user.username }, user.username + " can try again." );
		},

		/**
		 * Deletes an account and everything that is its own, once the admin agrees.
		 *
		 * @param {{ username: string }} user The account
		 */
		async remove( user ) {
			const yes = await this.$confirm( {
				title  : "Delete " + user.username + "?",
				body   : "Their conversations, notes, routines, secrets, tokens and audit lines go too. It cannot be undone. Backups made before still have them, and restoring one brings them back.",
				yes    : "Delete",
				danger : true
			} );
			if ( yes ) {
				const result = await this.change( "/users/delete", { username: user.username }, "Deleted " + user.username + "." );
				( ( result.data && result.data.warnings ) || [] ).forEach( text => this.$toast.error( text ) );
			}
		},

		/**
		 * @param {string} path What to call
		 * @param {object} body What to send
		 * @param {string} done What to say when it worked
		 * @returns {Promise<object>} What the API answered
		 */
		async change( path, body, done ) {
			const result = await this.$api.post( path, body );
			if ( result.ok ) {
				this.$toast.success( done );
			} else {
				this.$toast.error( result.error );
			}
			await this.load();
			return result;
		}
	};
}
