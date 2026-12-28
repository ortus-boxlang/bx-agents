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
 * The Review tab of the Decisions page (admin): GET /guard/review and POST /guard/review/mark.
 *
 * @returns {object} Alpine component state and actions
 */
export function reviewPanel() {
	return {
		/** @type {Array<object>} What was held or blocked, newest first */
		checks : [],
		/** @type {boolean} True while loading */
		busy   : false,
		/** @type {string} Why it did not work */
		status : "",

		actionText,
		scoreText,

		/** Loads the checks. */
		async init() {
			this.busy = true;
			const result = await this.$api.get( "/guard/review" );
			this.busy = false;
			this.checks = result.ok ? result.data.checks || [] : [];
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
				check.verdict = correct ? "correct" : "wrong";
			}
		}
	};
}
