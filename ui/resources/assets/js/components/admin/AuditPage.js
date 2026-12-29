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
 * @param {string|number} days Only the last so many days; 0 or blank for all
 * @param {string} actor Only this person; blank for everyone
 *
 * @returns {string} The path to ask, with its filters
 */
export function auditPath( days, actor ) {
	const query = new URLSearchParams();
	if ( Number( days ) > 0 ) {
		query.set( "days", String( Number( days ) ) );
	}
	if ( actor ) {
		query.set( "actor", actor );
	}
	const text = query.toString();
	return text ? "/audit?" + text : "/audit";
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
		/** @type {Array<string>} Everyone who has a line */
		actors  : [],
		/** @type {string} Only the last so many days; "0" for all */
		days    : "0",
		/** @type {string} Only this person; blank for everyone */
		actor   : "",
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
			const result = await this.$api.get( auditPath( this.days, this.actor ) );
			this.busy = false;
			this.failed = result.ok ? "" : result.error || "Could not load the audit log.";
			this.entries = result.ok ? result.data.entries || [] : [];
			this.actors = result.ok ? result.data.actors || [] : this.actors;
		}
	};
}
