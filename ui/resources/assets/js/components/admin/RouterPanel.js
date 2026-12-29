import { differsText } from "./GuardPanel.js";

/**
 * What POST /router takes, from the form.
 *
 * @param {{ enabled: boolean, minConfidence: number|string, profiles: Array<object>, agents: Array<object> }} form The panel state
 *
 * @returns {{ enabled: boolean, minConfidence: number, from: string[], agents: string[], descriptions: object }} The request body
 */
export function routerBody( form ) {
	const chosen = form.profiles.filter( p => p.chosen );
	return {
		enabled       : form.enabled,
		minConfidence : Number( form.minConfidence ),
		from          : chosen.map( p => p.name ),
		agents        : ( form.agents || [] ).filter( a => a.chosen ).map( a => a.name ),
		descriptions  : Object.fromEntries( chosen.map( p => [
			p.name,
			p.description
		] ) )
	};
}

/**
 * The scores of a routing, best first.
 *
 * @param {object|undefined} scores Probability by profile name
 *
 * @returns {string} For example "coder 0.91, fast 0.09"
 */
export function scoresText( scores ) {
	return Object.entries( scores || {} )
		.sort( ( a, b ) => b[ 1 ] - a[ 1 ] )
		.map( ( [
			name,
			score
		] ) => name + " " + Number( score ).toFixed( 2 ) )
		.join( ", " );
}

/**
 * The Router tab of the Decisions page (admin): GET and POST /router, /router/reset and /router/try.
 *
 * @returns {object} Alpine component state and actions
 */
export function routerPanel() {
	return {
		/** @type {boolean} True when runs are routed */
		enabled       : false,
		/** @type {number} Below this the default profile is used */
		minConfidence : 0.6,
		/** @type {string} "web" when saved here, "file" when from Agent.yml */
		source        : "",
		/** @type {string[]} What the web app holds differently from Agent.yml */
		differs       : [],
		/** @type {Array<object>} Every profile, with whether it may be picked */
		profiles      : [],
		/** @type {Array<object>} Every sub-agent, with whether it may answer */
		agents        : [],
		/** @type {string} A message to try */
		text          : "",
		/** @type {object|null} What the router would do with it */
		tried         : null,
		/** @type {boolean} True while waiting */
		busy          : false,
		/** @type {string} What happened, or why it did not */
		status        : "",

		scoresText,
		differsText,

		/** Loads the settings. */
		async init() {
			this.show( await this.$api.get( "/router" ), "" );
		},

		/**
		 * @param {object} result An answer of a /router call
		 * @param {string} done What to say when it worked
		 */
		show( result, done ) {
			this.busy = false;
			if ( !result.ok ) {
				this.status = result.error || "That did not work.";
				return;
			}
			this.enabled = result.data.enabled;
			this.minConfidence = result.data.minConfidence;
			this.source = result.data.source;
			this.differs = result.data.differs || [];
			this.profiles = result.data.profiles || [];
			this.agents = result.data.agents || [];
			this.status = done;
		},

		/** Saves the settings. */
		async save() {
			this.busy = true;
			this.show( await this.$api.post( "/router", routerBody( this ) ), "Saved. These settings now win over Agent.yml." );
		},

		/** Goes back to Agent.yml. */
		async reset() {
			this.busy = true;
			this.show( await this.$api.post( "/router/reset", {} ), "Back to the settings of Agent.yml." );
		},

		/** Asks which profile a message would get. */
		async tryIt() {
			this.busy = true;
			const result = await this.$api.post( "/router/try", { text: this.text } );
			this.busy = false;
			this.tried = result.ok ? result.data : null;
			this.status = result.ok ? "" : result.error || "Could not try it.";
		}
	};
}
