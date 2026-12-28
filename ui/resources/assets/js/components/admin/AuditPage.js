/**
 * The colour of a result's chip.
 *
 * @param {string} outcome ok, shadow, held, rejected or blocked
 *
 * @returns {string} ok, warn or bad
 */
export function outcomeKind( outcome ) {
	if ( outcome === "ok" ) {
		return "ok";
	}
	return outcome === "blocked" || outcome === "rejected" ? "bad" : "warn";
}

/**
 * The Audit page (admin): GET /audit.
 *
 * @returns {object} Alpine component state and actions
 */
export function auditPage() {
	return {
		/** @type {Array<object>} The lines, newest first */
		entries : [],
		/** @type {boolean} True while loading */
		busy    : false,
		/** @type {string} Why it did not load */
		failed  : "",

		outcomeKind,

		/** Loads the lines when the page opens. */
		init() {
			return this.load();
		},

		/** Loads the lines. */
		async load() {
			this.busy = true;
			const result = await this.$api.get( "/audit" );
			this.busy = false;
			this.failed = result.ok ? "" : result.error || "Could not load the audit log.";
			this.entries = result.ok ? result.data.entries || [] : [];
		}
	};
}
