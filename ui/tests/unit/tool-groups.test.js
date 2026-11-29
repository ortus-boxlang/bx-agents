import { describe, expect, it } from "vitest";
import { groupCount, groupIsOpen, groupTools, namesToChange, OPEN_LIMIT, withToolPicker } from "../../resources/assets/js/utils/toolGroups.js";

const tool = ( name, extra = {} ) => ( { name, on: true, ...extra } );

describe( "groupTools", () => {
	it( "groups by the word before the first underscore, 'other' last", () => {
		const groups = groupTools( [
			tool( "note_add" ),
			tool( "ping" ),
			tool( "issue_open" ),
			tool( "note_list" )
		], "" );
		expect( groups.map( g => g.key ) ).toEqual( [
			"issue",
			"note",
			"other"
		] );
		expect( groups[ 1 ].tools.map( t => t.name ) ).toEqual( [
			"note_add",
			"note_list"
		] );
	} );

	it( "searches the name and the description", () => {
		const tools = [
			tool( "note_add", { description: "Keeps a note" } ),
			tool( "issue_open" )
		];
		expect( groupTools( tools, "KEEPS" ).map( g => g.key ) ).toEqual( [ "note" ] );
	} );
} );

describe( "groupCount", () => {
	it( "says all, some or none, and how many the person may change", () => {
		const group = groupTools( [
			tool( "a_1" ),
			tool( "a_2", { on: false } ),
			tool( "a_3", { on: false, locked: true } )
		], "" )[ 0 ];
		expect( groupCount( group ) ).toEqual( { on: 1, total: 3, state: "some", free: 2 } );
		expect( groupCount( { tools: [ tool( "a_1" ) ] } ).state ).toBe( "all" );
		expect( groupCount( { tools: [ tool( "a_1", { on: false } ) ] } ).state ).toBe( "none" );
	} );
} );

describe( "namesToChange", () => {
	const group = {
		tools : [
			tool( "a_1" ),
			tool( "a_2", { locked: true } )
		]
	};

	it( "leaves a locked tool alone when turning on, and takes every tool when turning off", () => {
		expect( namesToChange( group, true ) ).toEqual( [ "a_1" ] );
		expect( namesToChange( group, false ) ).toEqual( [
			"a_1",
			"a_2"
		] );
	} );
} );

describe( "groupIsOpen", () => {
	it( "starts open for a short list, closed for a long one, open while searching whatever was closed, and obeys the person", () => {
		expect( groupIsOpen( OPEN_LIMIT, false, undefined ) ).toBe( true );
		expect( groupIsOpen( OPEN_LIMIT + 1, false, undefined ) ).toBe( false );
		expect( groupIsOpen( OPEN_LIMIT + 1, true, undefined ) ).toBe( true );
		expect( groupIsOpen( OPEN_LIMIT + 1, true, false ) ).toBe( true );
		expect( groupIsOpen( 3, false, false ) ).toBe( false );
	} );
} );

describe( "withToolPicker", () => {
	const make = ( count ) => {
		const calls = [];
		const host = withToolPicker( {
			items : Array.from( { length: count }, ( _, i ) => tool( ( i < count / 2 ? "a_" : "b_" ) + i ) ),
			get toolItems() {
				return this.items;
			},
			async setTools( names, on ) {
				calls.push( [
					names,
					on
				] );
			}
		} );
		return { host, calls };
	};

	it( "keeps the host's getters and adds the groups and the count", () => {
		const { host } = make( 4 );
		expect( host.toolGroups.map( g => g.key ) ).toEqual( [
			"a",
			"b"
		] );
		expect( host.toolsOnCount ).toBe( 4 );
		host.toolQuery = "b_3";
		expect( host.toolGroups.map( g => g.key ) ).toEqual( [ "b" ] );
	} );

	it( "opens and closes a group, and all of them", () => {
		const { host } = make( 30 );
		const [ a ] = host.toolGroups;
		expect( host.groupOpen( a ) ).toBe( false );
		host.flipGroup( a );
		expect( host.groupOpen( a ) ).toBe( true );
		host.openAllGroups( false );
		expect( host.groupOpen( a ) ).toBe( false );
	} );

	it( "switches a group with one setTools call", async() => {
		const { host, calls } = make( 4 );
		await host.switchGroup( host.toolGroups[ 0 ], false );
		expect( calls ).toEqual( [
			[
				[
					"a_0",
					"a_1"
				],
				false
			]
		] );
	} );
} );
