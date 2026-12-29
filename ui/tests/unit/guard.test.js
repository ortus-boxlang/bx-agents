import { describe, expect, it } from "vitest";
import { auditPath, outcomeKind } from "../../resources/assets/js/components/admin/AuditPage.js";
import { actionText, countsText, differsText, guardBody, scoreText } from "../../resources/assets/js/components/admin/GuardPanel.js";

describe( "guard pages", () => {
	it( "sends numbers and trimmed questions", () => {
		const form = {
			enabled     : true,
			shadow      : false,
			reviewAbove : "0.4",
			rejectAbove : "0.8",
			provider    : "",
			tools       : [
				" Unsafe? ",
				"",
				"Deletes?"
			],
			toolResults : [ "" ],
			input       : [ "" ],
			output      : [ "" ]
		};
		expect( guardBody( form ) ).toMatchObject( {
			reviewAbove : 0.4,
			rejectAbove : 0.8,
			tools       : [
				"Unsafe?",
				"Deletes?"
			],
			input : []
		} );
	} );

	it( "names what the web app holds differently from Agent.yml", () => {
		expect( differsText( [] ) ).toBe( "" );
		expect( differsText( [
			"tools",
			"rejectAbove"
		] ) ).toBe( "Differs from Agent.yml: tools, rejectAbove." );
	} );

	it( "asks the audit log with its filters", () => {
		expect( auditPath( "0", "" ) ).toBe( "/audit" );
		expect( auditPath( "7", "ana b" ) ).toBe( "/audit?days=7&actor=ana+b" );
	} );

	it( "counts the last 7 days in words", () => {
		expect( countsText( { checked: 0 } ) ).toBe( "" );
		expect( countsText( { checked: 1240, wouldBlock: 18, wouldAsk: 41, blocked: 0 } ) ).toBe( "Last 7 days: 1,240 checked, 18 would block, 41 would ask" );
	} );

	it( "says what happened, or what would have", () => {
		expect( actionText( { action: "reject", shadow: false } ) ).toBe( "blocked" );
		expect( actionText( { action: "review", shadow: true } ) ).toBe( "would ask" );
		expect( scoreText( 0.931 ) ).toBe( "scored 0.93" );
		expect( scoreText( -1 ) ).toBe( "could not check" );
		expect( outcomeKind( "shadow" ) ).toBe( "warn" );
	} );
} );
