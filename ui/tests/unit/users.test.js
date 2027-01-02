/**
 * The Users page: what a chip says about an account, the password it makes up, and who may be touched.
 */
import { describe, expect, it } from "vitest";
import { randomPassword, stateOf, usersPage } from "../../resources/assets/js/components/admin/UsersPage.js";

const fine = { active: true, locked: false, canSignIn: true, mustChange: false };

describe( "stateOf", () => {
	it( "says the one thing that matters most", () => {
		expect( stateOf( fine ).label ).toBe( "Active" );
		expect( stateOf( { ...fine, mustChange: true } ).label ).toBe( "New password" );
		expect( stateOf( { ...fine, canSignIn: false, mustChange: true } ).label ).toBe( "No password" );
		expect( stateOf( { ...fine, locked: true, mustChange: true } ).label ).toBe( "Locked" );
		expect( stateOf( { ...fine, active: false, locked: true } ).label ).toBe( "Disabled" );
	} );
} );

describe( "randomPassword", () => {
	it( "is 20 characters that cannot be misread, and never the same", () => {
		const made = Array.from( { length: 200 }, randomPassword );
		expect( new Set( made ).size ).toBe( 200 );
		made.forEach( one => expect( one ).toMatch( /^[a-km-zA-HJ-NP-Z2-9]{20}$/ ) );
	} );
} );

describe( "usersPage", () => {
	/**
	 * @param {object} answer What the API answers a POST
	 * @returns {{ page: object, sent: Array }} The component and what it sent
	 */
	function pageWith( answer ) {
		const sent = [];
		const page = usersPage();
		page.$api = {
			get  : async() => ( { ok: true, data: { users: [] } } ),
			post : async( path, body ) => sent.push( [
				path,
				body
			] ) && answer
		};
		page.$toast = { success() {}, error() {} };
		return { page, sent };
	}

	it( "sends only what the dialog is about", async() => {
		const { page, sent } = pageWith( { ok: true, data: {} } );
		page.ask( "edit", { username: "bob", displayName: "Bob", admin: false } );
		await page.save();
		page.ask( "password", { username: "bob" } );
		page.form.password = "a long password";
		await page.save();
		expect( sent ).toEqual( [
			[
				"/users/update",
				{ username: "bob", displayName: "Bob", admin: false }
			],
			[
				"/users/password",
				{ username: "bob", password: "a long password" }
			]
		] );
	} );

	it( "keeps the dialog open and says why when it is refused", async() => {
		const { page } = pageWith( { ok: false, error: "Taken" } );
		page.ask( "add" );
		await page.save();
		expect( page.formOpen ).toBe( true );
		expect( page.problem ).toBe( "Taken" );
	} );
} );
