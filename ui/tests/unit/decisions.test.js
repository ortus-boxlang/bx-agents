import { describe, it, expect } from "vitest";
import { takeDraft } from "../../resources/assets/js/components/admin/GuardPanel.js";
import { askBody, GUARD_DRAFT, providerText, scoreText } from "../../resources/assets/js/components/admin/DecisionsPage.js";

describe( "decisions page helpers", () => {
	const form = {
		text     : "Buy now",
		question : "Is this spam?",
		type     : "yesno",
		choices  : "a\n\n b ",
		provider : "typesafe",
		compare  : ""
	};

	it( "sends no choices with a yes or no question", () => {
		expect( askBody( form ) ).toEqual( { text: "Buy now", question: "Is this spam?", type: "yesno", provider: "typesafe" } );
	} );

	it( "sends one choice per line, and the second provider", () => {
		const body = askBody( { ...form, type: "choice", compare: "openai" } );
		expect( body.choices ).toEqual( [
			"a",
			"b"
		] );
		expect( body.compare ).toBe( "openai" );
	} );

	it( "names a missing key and writes a score", () => {
		expect( providerText( { name: "openai", ready: false, keyEnvVar: "OPENAI_API_KEY" } ) ).toBe( "openai (OPENAI_API_KEY not set)" );
		expect( scoreText( { score: 0.9712 } ) ).toBe( "0.97" );
	} );

	it( "hands a question to the Guard tab once, and only for a real check", () => {
		const items = new Map();
		const storage = { getItem: ( key ) => items.get( key ) ?? null, setItem: ( key, value ) => items.set( key, value ), removeItem: ( key ) => items.delete( key ) };
		storage.setItem( GUARD_DRAFT, JSON.stringify( { check: "tools", question: "Unsafe?" } ) );
		expect( takeDraft( storage ) ).toEqual( { check: "tools", question: "Unsafe?" } );
		expect( takeDraft( storage ) ).toBeNull();
		storage.setItem( GUARD_DRAFT, JSON.stringify( { check: "enabled", question: "x" } ) );
		expect( takeDraft( storage ) ).toBeNull();
	} );
} );
