/**
 * How long something took, in the unit that reads best.
 *
 * @param {number} ms Milliseconds
 *
 * @returns {string} For example "0.4s" or "12ms"
 */
export function tookText( ms ) {
	const value = Number( ms || 0 );
	return value < 100 ? value + "ms" : ( value / 1000 ).toFixed( 1 ) + "s";
}

/**
 * The end of a run id, which is enough to tell runs apart on the page.
 *
 * @param {string} runId A run id
 *
 * @returns {string} Its last eight characters
 */
export function shortId( runId ) {
	return String( runId || "" ).slice( -8 );
}

/**
 * The colour of a result.
 *
 * @param {string} status ok, waiting, stopped, error or running
 *
 * @returns {string} The chip's class
 */
export function statusKind( status ) {
	return { ok: "ok", waiting: "warn", stopped: "warn", error: "bad" }[ status ] || "";
}

/**
 * Who a run was for.
 *
 * @param {{ user: string, source: string }} run A run
 *
 * @returns {string} The person, otherwise where it came from
 */
export function userText( run ) {
	const user = String( run.user || "" );
	return user.startsWith( "v:" ) ? "visitor" : user || run.source || "";
}

/**
 * The steps of a run and of its subagent runs, in order, each with the agent that did it.
 *
 * @param {{ run: object, steps: Array<object>, children: Array<object> }} detail GET /runs/get
 *
 * @returns {Array<object>} The steps with `who`
 */
export function stepsOf( detail ) {
	const own = detail.steps.map( step => ( { ...step, who: detail.run.agent } ) );
	// each subagent run gets a line of its own, so its result shows even when it made no call
	return own.concat( ...( detail.children || [] ).map( child => [
		{ who: child.run.agent, type: "subagent", name: child.run.errorType || "", status: child.run.status, tokens: child.run.tokens, ms: child.run.ms },
		...stepsOf( child )
	] ) );
}

/**
 * The Activity page (admin): the runs (GET /runs) and one run opened (GET /runs/get).
 *
 * @returns {object} Alpine component state and actions
 */
export function activityPage() {
	// only the newest answer counts: an older one that arrives late is dropped
	let lists = 0;
	let opens = 0;
	return {
		/** @type {Array<object>} The runs, newest first */
		runs   : [],
		/** @type {object|null} The opened run with its steps */
		opened : null,
		/** @type {string} How many days are listed */
		days   : "1",
		/** @type {string} Only this agent's runs */
		agent  : "",
		/** @type {string[]} The agents that ran in the period */
		agents : [],
		/** @type {string} Only runs that ended this way */
		status : "",
		/** @type {boolean} True while loading */
		busy   : false,
		/** @type {string} Why nothing could be loaded */
		failed : "",

		tookText,
		shortId,
		statusKind,
		userText,
		stepsOf,

		/** Loads the list, and the run named by ?run= */
		async init() {
			await this.load();
			const wanted = new URLSearchParams( window.location.search ).get( "run" );
			if ( wanted ) {
				await this.open( wanted );
			}
		},

		/** @param {string} at "yyyy-MM-dd HH:mm:ss" @returns {string} The time, with the date when not today only */
		timeText( at ) {
			return this.days === "1" ? String( at ).slice( 11, 16 ) : String( at ).slice( 5, 16 );
		},

		/** Loads the runs. */
		async load() {
			this.busy = true;
			const call = ++lists;
			const result = await this.$api.get( "/runs?days=" + this.days + "&status=" + this.status + "&agent=" + encodeURIComponent( this.agent ) );
			if ( call !== lists ) {
				return;
			}
			this.busy = false;
			this.failed = result.ok ? "" : result.error || "Could not load the runs.";
			this.runs = result.ok ? result.data.runs || [] : [];
			this.agents = result.ok ? result.data.agents || [] : this.agents;
		},

		/** @param {string} runId The run to show */
		async open( runId ) {
			const call = ++opens;
			const result = await this.$api.get( "/runs/get?id=" + encodeURIComponent( runId ) );
			if ( call !== opens ) {
				return;
			}
			this.failed = result.ok ? "" : result.error || "Could not load the run.";
			this.opened = result.ok ? result.data : null;
		}
	};
}
