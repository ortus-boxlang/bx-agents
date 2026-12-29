import { describe, expect, it } from "vitest";
import { routerBody, scoresText } from "../../resources/assets/js/components/admin/RouterPanel.js";

describe( "router tab", () => {
	it( "sends the chosen profiles and their descriptions", () => {
		const profiles = [
			{ name: "fast", chosen: true, description: "short" },
			{ name: "coder", chosen: false, description: "code" }
		];
		expect( routerBody( { enabled: true, minConfidence: "0.7", profiles } ) ).toEqual( {
			enabled       : true,
			agents        : [],
			minConfidence : 0.7,
			from          : [ "fast" ],
			descriptions  : { fast: "short" }
		} );
	} );

	it( "reads scores best first", () => {
		expect( scoresText( { fast: 0.09, coder: 0.91 } ) ).toBe( "coder 0.91, fast 0.09" );
		expect( scoresText( undefined ) ).toBe( "" );
	} );
} );
