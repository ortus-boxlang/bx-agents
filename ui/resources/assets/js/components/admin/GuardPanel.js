import { GUARD_DRAFT } from "./DecisionsPage.js";

const FIELDS = [
	"tools",
	"toolResults",
	"input",
	"output"
];

/**
 * What POST /guard takes, from the form.
 *
 * @param {object} form The panel state
 *
 * @returns {object} The request body
 */
export function guardBody( form ) {
	return {
		enabled     : form.enabled,
		shadow      : form.shadow,
		reviewAbove : Number( form.reviewAbove ),
		rejectAbove : Number( form.rejectAbove ),
		...Object.fromEntries( FIELDS.map( name => [
			name,
			form[ name ].trim()
		] ) )
	};
}

/**
 * What the guard did, or would have done in shadow mode.
 *
 * @param {{ action: string, shadow: boolean }} check One check
 *
 * @returns {string} For example "would block"
 */
export function actionText( check ) {
	const block = check.action === "reject";
	if ( check.shadow ) {
		return block ? "would block" : "would ask";
	}
	return block ? "blocked" : "held";
}

/**
 * @param {number} probability From 0 to 1, or -1 when it could not be checked
 *
 * @returns {string} For example "scored 0.93"
 */
export function scoreText( probability ) {
	return probability < 0 ? "could not check" : "scored " + Number( probability ).toFixed( 2 );
}

/**
 * Takes the question Try it left, once.
 *
 * @param {Storage} storage The session storage
 *
 * @returns {{ check: string, question: string }|null} The check to fill, or null when there is none
 */
export function takeDraft( storage ) {
	const text = storage.getItem( GUARD_DRAFT );
	storage.removeItem( GUARD_DRAFT );
	try {
		const draft = JSON.parse( text );
		return draft && FIELDS.includes( draft.check ) && draft.question ? draft : null;
	} catch {
		return null;
	}
}

/**
 * The Guard tab of the Decisions page (admin): GET and POST /guard and /guard/reset.
 *
 * @returns {object} Alpine component state and actions
 */
export function guardPanel() {
	return {
		/** @type {boolean} True while the guard checks */
		enabled     : false,
		/** @type {boolean} True to record only */
		shadow      : true,
		/** @type {number} From this a person is asked */
		reviewAbove : 0.5,
		/** @type {number} From this it is blocked */
		rejectAbove : 0.9,
		/** @type {string} The question before a tool runs */
		tools       : "",
		/** @type {string} The question about a tool's result */
		toolResults : "",
		/** @type {string} The question about what a person sends */
		input       : "",
		/** @type {string} The question about a reply */
		output      : "",
		/** @type {string} "web" when saved here, "file" when from Agent.yml */
		source      : "",
		/** @type {boolean} True while waiting */
		busy        : false,
		/** @type {string} What happened, or why it did not */
		status      : "",

		/** Loads the settings. */
		async init() {
			this.show( await this.$api.get( "/guard" ), "" );
			const draft = takeDraft( window.sessionStorage );
			if ( draft ) {
				this[ draft.check ] = draft.question;
				this.status = "Your question is filled in but not saved. Turn the guard on and press Save to use it.";
			}
		},

		/**
		 * @param {object} result An answer of a /guard call
		 * @param {string} done What to say when it worked
		 */
		show( result, done ) {
			this.busy = false;
			if ( !result.ok ) {
				this.status = result.error || "That did not work.";
				return;
			}
			[
				"enabled",
				"shadow",
				"reviewAbove",
				"rejectAbove",
				"source",
				...FIELDS
			].forEach( name => {
				this[ name ] = result.data[ name ];
			} );
			this.status = done;
		},

		/** Saves the settings. */
		async save() {
			this.busy = true;
			this.show( await this.$api.post( "/guard", guardBody( this ) ), "Saved. These settings now win over Agent.yml." );
		},

		/** Goes back to Agent.yml. */
		async reset() {
			this.busy = true;
			this.show( await this.$api.post( "/guard/reset", {} ), "Back to the settings of Agent.yml." );
		}
	};
}

/**
 * @param {object} counts { checked, blocked, asked, wouldBlock, wouldAsk }
 *
 * @returns {string} The last 7 days in words, or "" before anything was checked
 */
export function countsText( counts ) {
	if ( !counts || !counts.checked ) {
		return "";
	}
	const parts = [ counts.checked.toLocaleString( "en-US" ) + " checked" ];
	[
		[
			"blocked",
			"blocked"
		],
		[
			"asked",
			"asked"
		],
		[
			"wouldBlock",
			"would block"
		],
		[
			"wouldAsk",
			"would ask"
		]
	].forEach( ( [
		key,
		words
	] ) => {
		if ( counts[ key ] ) {
			parts.push( counts[ key ].toLocaleString( "en-US" ) + " " + words );
		}
	} );
	return "Last 7 days: " + parts.join( ", " );
}

/**
 * The Review tab of the Decisions page (admin): GET /guard/review, POST /guard/review/mark and
 * POST /guard/samples/delete.
 *
 * @returns {object} Alpine component state and actions
 */
export function reviewPanel() {
	return {
		/** @type {Array<object>} What was held or blocked, newest first */
		checks  : [],
		/** @type {object} The last 7 days, counted */
		counts  : {},
		/** @type {Array<object>} The marked checks kept as test samples */
		samples : [],
		/** @type {boolean} True while loading */
		busy    : false,
		/** @type {string} Why it did not work */
		status  : "",

		actionText,
		scoreText,
		countsText,

		/** Loads the checks when the tab opens. */
		init() {
			return this.load();
		},

		/** Loads the checks, the counts and the samples. */
		async load() {
			this.busy = true;
			const result = await this.$api.get( "/guard/review" );
			this.busy = false;
			this.checks = result.ok ? result.data.checks || [] : [];
			this.counts = result.ok ? result.data.counts || {} : {};
			this.samples = result.ok ? result.data.samples || [] : [];
			this.status = result.ok ? "" : result.error || "Could not load the checks.";
		},

		/**
		 * @param {object} check The check
		 * @param {boolean} correct Whether the guard was right
		 */
		async mark( check, correct ) {
			const result = await this.$api.post( "/guard/review/mark", { id: check.id, correct } );
			this.status = result.ok ? "" : result.error || "Could not save that.";
			if ( result.ok ) {
				await this.load();
			}
		},

		/** @param {object} sample The sample to delete */
		async removeSample( sample ) {
			const result = await this.$api.post( "/guard/samples/delete", { id: sample.id } );
			this.status = result.ok ? "" : result.error || "Could not delete that.";
			if ( result.ok ) {
				this.samples = this.samples.filter( ( other ) => other.id !== sample.id );
			}
		}
	};
}
