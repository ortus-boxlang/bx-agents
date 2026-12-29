import { describe, it, expect } from "vitest";
import { approvalActions, needsAttention, routinesPage, routineSummary, routineLine } from "../../resources/assets/js/components/routines/RoutinesPage.js";

describe( "routine helpers", () => {
	it( "knows which routines need attention", () => {
		expect( needsAttention( { statusText: "failed last time" } ) ).toBe( true );
		expect( needsAttention( { statusText: "paused after failures" } ) ).toBe( true );
		expect( needsAttention( { statusText: "paused" } ) ).toBe( false );
	} );

	it( "counts the routines for the summary", () => {
		const rows = [
			{ statusText: "ok", enabled: true },
			{ statusText: "failed last time", enabled: true },
			{ statusText: "paused", enabled: false }
		];
		expect( routineSummary( rows ).map( c => c.text ) ).toEqual( [
			"3 routines",
			"1 ok",
			"0 waiting for approval",
			"1 needs attention",
			"1 paused"
		] );
	} );

	it( "says what comes next and where answers go", () => {
		expect( routineLine( { destination: "routine" } ) ).toBe( "Next run: none. Last run: never. Answers go to its own conversation." );
		expect( routineLine( { destination: "gateway:slack", destinationChat: "C1", nextRunText: "in 2h", lastRunText: "today", lastStatus: "ok" } ) )
			.toBe( "Next run: in 2h. Last run: today, ok. Answers go to gateway:slack (chat C1)." );
	} );
} );

describe( "a waiting run", () => {
	it( "says what each held call is", () => {
		expect( approvalActions( [
			{ toolName: "wipe", toolArgs: { all: true }, reason: "risky" },
			{}
		] ) ).toEqual( [
			{ name: "wipe", args: "{\"all\":true}", reason: "risky" },
			{ name: "action", args: "", reason: "" }
		] );
	} );
} );

describe( "the approval dialog", () => {
	it( "ignores the reply for a dialog that was replaced", async() => {
		const waiting = [];
		const page = routinesPage();
		page.$api = { get: () => new Promise( resolve => waiting.push( resolve ) ) };
		const reply = toolName => ( { ok: true, data: { pending: true, pendingActions: [ { toolName } ] } } );

		const first = page.review( { name: "a", approvalThread: "t-a" } );
		page.approval.open = false;
		const second = page.review( { name: "b", approvalThread: "t-b" } );
		waiting[ 1 ]( reply( "send" ) );
		waiting[ 0 ]( reply( "wipe" ) );
		await Promise.all( [
			first,
			second
		] );

		expect( page.approval.threadId ).toBe( "t-b" );
		expect( page.approval.actions.map( a => a.name ) ).toEqual( [ "send" ] );
	} );

	it( "lets an admin approve their own routine", () => {
		const page = routinesPage();
		page.admin = true;

		expect( page.othersRoutine( { ownerId: "root", mine: true } ) ).toBe( false );
		expect( page.othersRoutine( { ownerId: "ana", mine: false } ) ).toBe( true );
	} );
} );
