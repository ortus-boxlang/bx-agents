import { differsText } from "./GuardPanel.js";

/**
 * The Settings tab of the Decisions page (admin): GET and POST /app-settings and /app-settings/reset.
 *
 * @returns {object} Alpine component state and actions
 */
export function settingsPanel() {
	return {
		/** @type {string} The decision provider in force */
		provider   : "",
		/** @type {string[]} The providers that can make decisions */
		providers  : [],
		/** @type {number} How many days of runs are kept */
		keepDays   : 30,
		/** @type {boolean} True when runs are traced */
		tracing    : false,
		/** @type {string} The middleware list, as YAML */
		middleware : "",
		/** @type {string[]} What the web app holds differently from Agent.yml */
		differs    : [],
		/** @type {boolean} True while waiting */
		busy       : false,
		/** @type {string} What happened, or why it did not */
		status     : "",

		differsText,

		/** Loads the settings. */
		async init() {
			this.show( await this.$api.get( "/app-settings" ), "" );
		},

		/**
		 * @param {object} result An answer of an /app-settings call
		 * @param {string} done What to say when it worked
		 */
		show( result, done ) {
			this.busy = false;
			if ( !result.ok ) {
				this.status = result.error || "That did not work.";
				return;
			}
			[
				"provider",
				"providers",
				"keepDays",
				"tracing",
				"middleware",
				"differs"
			].forEach( name => {
				this[ name ] = result.data[ name ];
			} );
			this.status = done;
		},

		/** Saves the settings. */
		async save() {
			this.busy = true;
			this.show( await this.$api.post( "/app-settings", {
				provider   : this.provider,
				keepDays   : this.tracing ? Number( this.keepDays ) : "",
				middleware : this.middleware
			} ), "Saved. These settings now win over Agent.yml." );
		},

		/** Goes back to Agent.yml. */
		async reset() {
			this.busy = true;
			this.show( await this.$api.post( "/app-settings/reset", {} ), "Back to the settings of Agent.yml." );
		}
	};
}
