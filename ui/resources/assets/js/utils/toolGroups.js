/**
 * Tools in groups, for any screen that lists many of them: the Registry, the connector tools drawer and the embeds form.
 * A group is the word before the first underscore ("note_remember" is in "note"), so 50 tools become a handful of groups
 * that open, close and switch together. The pure helpers need no browser; toolPicker() is the shared Alpine part.
 */

/** A list longer than this starts with its groups closed (a search opens the ones that match). */
export const OPEN_LIMIT = 20;

/**
 * @param {Array<{ name: string, description?: string }>} tools The tools
 * @param {string} query A search over the name and the description
 * @returns {Array<{ key: string, tools: Array<object> }>} The tools that match, grouped, groups by name with "other" last
 */
export function groupTools( tools, query ) {
	const term = String( query || "" ).trim().toLowerCase();
	const groups = {};
	tools.filter( t => !term || ( t.name + " " + ( t.description || "" ) ).toLowerCase().includes( term ) ).forEach( t => {
		const cut = t.name.indexOf( "_" );
		const key = cut > 0 ? t.name.slice( 0, cut ) : "other";
		( groups[ key ] = groups[ key ] || [] ).push( t );
	} );
	return Object.keys( groups )
		.sort( ( a, b ) => a === "other" ? 1 : b === "other" ? -1 : a < b ? -1 : 1 )
		.map( key => ( { key, tools: groups[ key ] } ) );
}

/**
 * @param {{ tools: Array<{ on?: boolean, locked?: boolean }> }} group A group from groupTools
 * @returns {{ on: number, total: number, state: string, free: number }} How many are on, of how many, "all" | "some" |
 *          "none", and how many the person may change (a locked tool is the admin's)
 */
export function groupCount( group ) {
	const total = group.tools.length;
	const on = group.tools.filter( t => t.on ).length;
	return {
		on,
		total,
		state : on === 0 ? "none" : on === total ? "all" : "some",
		free  : group.tools.filter( t => !t.locked ).length
	};
}

/**
 * The names a group switch changes: turning on leaves a locked tool alone, turning off takes them all.
 *
 * @param {{ tools: Array<{ name: string, locked?: boolean }> }} group A group
 * @param {boolean} on The new state
 * @returns {string[]} The tool names to send
 */
export function namesToChange( group, on ) {
	return group.tools.filter( t => !( on && t.locked ) ).map( t => t.name );
}

/**
 * @param {number} total How many tools there are
 * @param {boolean} searching Whether a search is typed
 * @param {boolean|undefined} chosen What the person did to this group, if anything (a search overrides it)
 * @returns {boolean} Whether a group shows its tools
 */
export function groupIsOpen( total, searching, chosen ) {
	// a search shows what it found, whatever was closed before it
	if ( searching ) {
		return true;
	}
	return typeof chosen === "boolean" ? chosen : total <= OPEN_LIMIT;
}

/**
 * The parts of a tool list every screen shares. The screen gives toolItems (a getter: { name, description?, on, locked? }),
 * setTools( names, on ) and setAllTools( on ); this gives the search, the groups, opening and closing, and the counts.
 * Copy it with its getters: withToolPicker( component ).
 *
 * @param {object} host The screen's component
 * @returns {object} The host with the picker added
 */
export function withToolPicker( host ) {
	const picker = {
		/** @type {string} The search */
		toolQuery   : "",
		/** @type {Object<string, boolean>} What the person opened or closed, by group */
		toolOpenMap : {},

		/** @returns {Array<object>} The groups that match the search */
		get toolGroups() {
			return groupTools( this.toolItems, this.toolQuery ).map( g => ( { ...g, count: groupCount( g ) } ) );
		},

		/** @returns {number} How many tools are on, of all of them */
		get toolsOnCount() {
			return this.toolItems.filter( t => t.on ).length;
		},

		/**
		 * @param {{ key: string, tools: Array<object> }} group A group
		 * @returns {boolean} Whether it shows its tools
		 */
		groupOpen( group ) {
			return groupIsOpen( this.toolItems.length, !!this.toolQuery.trim(), this.toolOpenMap[ group.key ] );
		},

		/** @param {{ key: string }} group A group */
		flipGroup( group ) {
			this.toolOpenMap = { ...this.toolOpenMap, [ group.key ]: !this.groupOpen( group ) };
		},

		/** @param {boolean} open True to open every group, false to close them */
		openAllGroups( open ) {
			const map = {};
			this.toolGroups.forEach( g => { map[ g.key ] = open; } );
			this.toolOpenMap = map;
		},

		/**
		 * @param {{ tools: Array<object> }} group A group
		 * @param {boolean} on True to turn its tools on, false to turn them off
		 * @returns {Promise<void>}
		 */
		async switchGroup( group, on ) {
			const names = namesToChange( group, on );
			if ( names.length ) {
				await this.setTools( names, on );
			}
		}
	};
	Object.defineProperties( host, Object.getOwnPropertyDescriptors( picker ) );
	return host;
}
