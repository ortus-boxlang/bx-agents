/**
 * The score of one answer as a two decimal number.
 *
 * @param {{ score: number }} result An answer
 *
 * @returns {string} For example "0.97"
 */
export function scoreText( result ) {
	return Number( result.score || 0 ).toFixed( 2 );
}

/**
 * How a provider reads in the lists.
 *
 * @param {{ name: string, ready: boolean, keyEnvVar: string }} provider A provider
 *
 * @returns {string} Its name, and the variable that is missing when it has no key
 */
export function providerText( provider ) {
	return provider.ready ? provider.name : provider.name + " (" + provider.keyEnvVar + " not set)";
}

/**
 * What POST /decisions/ask takes, from what was typed.
 *
 * @param {object} form The page state
 *
 * @returns {object} The request body
 */
export function askBody( form ) {
	const body = { text: form.text, question: form.question, type: form.type, provider: form.provider };
	if ( form.type !== "yesno" ) {
		body.choices = form.choices.split( "\n" ).map( line => line.trim() ).filter( Boolean );
	}
	if ( form.compare ) {
		body.compare = form.compare;
	}
	return body;
}

/**
 * The Decisions page (admin): the providers (GET /decisions) and one question at a time (POST /decisions/ask).
 *
 * @returns {object} Alpine component state and actions
 */
export function decisionsPage() {
	return {
		/** @type {Array<{ name: string, ready: boolean, keyEnvVar: string }>} The providers that can decide */
		providers : [],
		/** @type {string} The text to judge */
		text      : "",
		/** @type {string} The question */
		question  : "",
		/** @type {string} yesno, choice or score */
		type      : "yesno",
		/** @type {string} Choices or score levels, one per line */
		choices   : "",
		/** @type {string} Who is asked */
		provider  : "",
		/** @type {string} A second provider, or none */
		compare   : "",
		/** @type {boolean} True while waiting for an answer */
		busy      : false,
		/** @type {Array<object>} The answers */
		results   : [],
		/** @type {string} Why nothing could be asked */
		failed    : "",

		providerText,
		scoreText,

		/** Loads the providers and picks the configured one. */
		async init() {
			const result = await this.$api.get( "/decisions" );
			if ( !result.ok ) {
				this.failed = result.error || "Could not load the providers.";
				return;
			}
			this.providers = result.data.providers || [];
			this.provider = result.data.configured || "";
		},

		/** Asks the question. */
		async ask() {
			this.busy = true;
			this.failed = "";
			const result = await this.$api.post( "/decisions/ask", askBody( this ) );
			this.busy = false;
			if ( !result.ok ) {
				this.results = [];
				this.failed = result.error || "Could not ask.";
				return;
			}
			this.results = result.data.results || [];
		}
	};
}
