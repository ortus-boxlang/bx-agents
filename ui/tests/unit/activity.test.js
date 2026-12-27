import { describe, expect, it } from "vitest";
import { activityPage, shortId, statusKind, stepsOf, tookText, userText } from "../../resources/assets/js/components/admin/ActivityPage.js";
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
		const child = { run: { agent: "helper", status: "stopped" }, steps: [ { name: "b" } ], children: [] };
		const steps = stepsOf( { run: { agent: "boss" }, steps: [ { name: "a" } ], children: [ child ] } );
		expect( steps.map( step => step.who + " " + step.name ) ).toEqual( [
			"boss a",
			"helper ",
			"helper b"
		] );
	} );

	it( "drops an answer that arrives after a newer one", async() => {
		const waiting = [];
		const page = activityPage();
		page.$api = { get: () => new Promise( resolve => waiting.push( resolve ) ) };
		const older = page.load();
		const newer = page.load();
		waiting[ 1 ]( { ok: true, data: { runs: [ "new" ] } } );
		waiting[ 0 ]( { ok: true, data: { runs: [ "old" ] } } );
		await Promise.all( [
			older,
			newer
		] );
		expect( page.runs ).toEqual( [ "new" ] );
	} );

	it( "finds the run of a log line", () => {
		expect( runOf( "Tool started (call x#1) run=agent-12ab" ) ).toBe( "agent-12ab" );
		expect( runOf( "nothing here" ) ).toBe( "" );
	} );
} );
