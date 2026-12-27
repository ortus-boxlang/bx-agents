import { describe, expect, it } from "vitest";
import { shortId, statusKind, stepsOf, tookText, userText } from "../../resources/assets/js/components/admin/ActivityPage.js";
import { runOf } from "../../resources/assets/js/components/admin/LogsPage.js";

describe( "activity", () => {
	it( "reads times, ids and results", () => {
		expect( tookText( 12 ) ).toBe( "12ms" );
		expect( tookText( 4120 ) ).toBe( "4.1s" );
		expect( shortId( "agent-1234-abcdef123456" ) ).toBe( "ef123456" );
		expect( statusKind( "error" ) ).toBe( "bad" );
		expect( statusKind( "running" ) ).toBe( "" );
		expect( userText( { user: "", source: "telegram" } ) ).toBe( "telegram" );
		expect( userText( { user: "v:abc123", source: "web" } ) ).toBe( "visitor" );
	} );

	it( "lists a subagent's steps after its parent's", () => {
		const child = { run: { agent: "helper" }, steps: [ { name: "b" } ], children: [] };
		const steps = stepsOf( { run: { agent: "boss" }, steps: [ { name: "a" } ], children: [ child ] } );
		expect( steps.map( step => step.who + " " + step.name ) ).toEqual( [
			"boss a",
			"helper b"
		] );
	} );

	it( "finds the run of a log line", () => {
		expect( runOf( "Tool started (call x#1) run=agent-12ab" ) ).toBe( "agent-12ab" );
		expect( runOf( "nothing here" ) ).toBe( "" );
	} );
} );
