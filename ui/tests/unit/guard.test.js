import { describe, expect, it } from "vitest";
import { outcomeKind } from "../../resources/assets/js/components/admin/AuditPage.js";
import { actionText, guardBody, scoreText } from "../../resources/assets/js/components/admin/GuardPanel.js";

describe( "guard pages", () => {
	it( "sends numbers and trimmed questions", () => {
		const form = { enabled: true, shadow: false, reviewAbove: "0.4", rejectAbove: "0.8", tools: " Unsafe? ", toolResults: "", input: "", output: "" };
		expect( guardBody( form ) ).toMatchObject( { reviewAbove: 0.4, rejectAbove: 0.8, tools: "Unsafe?" } );
	} );

	it( "says what happened, or what would have", () => {
		expect( actionText( { action: "reject", shadow: false } ) ).toBe( "blocked" );
		expect( actionText( { action: "review", shadow: true } ) ).toBe( "would ask" );
		expect( scoreText( 0.931 ) ).toBe( "scored 0.93" );
		expect( scoreText( -1 ) ).toBe( "could not check" );
		expect( outcomeKind( "shadow" ) ).toBe( "warn" );
	} );
} );
