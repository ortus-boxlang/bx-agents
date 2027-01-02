/**
 * Users (admin) and My profile, against the real accounts of the dev agent. Every test makes the person it needs and
 * deletes them, so ada and bob stay as the other tests expect them.
 */
import { test, expect } from "./support.js";

const APP = "/chat";

/**
 * Opens the Users page and adds someone through its dialog.
 *
 * @param {import("@playwright/test").Page} page The page, signed in as an admin
 * @param {string} username Who to add
 * @returns {Promise<string>} The password the page made up for them
 */
async function addUser( page, username ) {
	await page.goto( APP + "/users" );
	await page.click( "#addUser" );
	await page.fill( "#userName", username );
	await page.fill( "#userDisplayName", "Cy " + username );
	await page.getByRole( "button", { name: "Make one" } ).click();
	const password = await page.inputValue( "#userPassword" );
	await page.click( "#saveUser" );
	await expect( row( page, username ) ).toContainText( "New password" );
	return password;
}

const row = ( page, username ) => page.getByRole( "row" ).filter( { hasText: username } );

/**
 * Deletes someone through the page, which asks first.
 *
 * @param {import("@playwright/test").Page} page The page, signed in as an admin
 * @param {string} username Who to delete
 * @returns {Promise<void>}
 */
async function deleteUser( page, username ) {
	await page.goto( APP + "/users" );
	await page.getByRole( "button", { name: "Delete " + username, exact: true } ).click();
	await expect( page.locator( "#confirmBody" ) ).toContainText( "Backups made before still have them" );
	await page.click( "#confirmYes" );
	await expect( row( page, username ) ).toHaveCount( 0 );
}

/**
 * @param {import("@playwright/test").Page} page A page nobody is signed in on
 * @param {string} username Who signs in
 * @param {string} password Their password
 * @returns {Promise<void>}
 */
async function signIn( page, username, password ) {
	await page.goto( APP + "/login.html" );
	await page.fill( "#username", username );
	await page.fill( "#password", password );
	await page.click( "button[type=submit]" );
}

test.describe( "Users", () => {
	test( "shows everyone, and offers nothing on yourself that would lock you out", async( { page, errors } ) => {
		await page.goto( APP + "/users" );
		await expect( row( page, "ada (you)" ) ).toContainText( "Admin" );
		await expect( row( page, "bob" ) ).toContainText( "Member" );
		await expect( page.getByRole( "button", { name: "Delete ada" } ) ).toBeHidden();
		await expect( page.getByRole( "button", { name: "Disable ada" } ) ).toBeHidden();
		await expect( page.getByRole( "button", { name: "Delete bob" } ) ).toBeVisible();
		expect( errors ).toEqual( [] );
	} );

	test( "says why a user cannot be added, and keeps the dialog open", async( { page } ) => {
		await page.goto( APP + "/users" );
		await page.click( "#addUser" );
		await page.fill( "#userName", "BOB" );
		await page.fill( "#userPassword", "a long password" );
		await page.click( "#saveUser" );
		await expect( page.locator( "dialog[open] [role=alert]" ) ).toContainText( "bob" );
	} );

	test( "adds someone, who has to pick a password before anything else, then disables and deletes them", async( { page, browser } ) => {
		const first = await addUser( page, "cy-first" );
		const context = await browser.newContext( { storageState: { cookies: [], origins: [] } } );
		const them = await context.newPage();
		await signIn( them, "cy-first", first );
		await expect( them ).toHaveURL( /\/chat\/password/ );
		await them.goto( APP + "/settings" );
		await expect( them ).toHaveURL( /\/chat\/password/ );
		await them.fill( "#current", first );
		await them.fill( "#next", "their own password" );
		await them.fill( "#again", "their own password" );
		await them.click( "button[type=submit]" );
		await expect( them.locator( "#whoAmI" ) ).toHaveText( "Cy cy-first" );

		await page.goto( APP + "/users" );
		await expect( row( page, "cy-first" ) ).toContainText( "Active" );
		await page.getByRole( "button", { name: "Disable cy-first" } ).click();
		await page.click( "#confirmYes" );
		await expect( row( page, "cy-first" ) ).toContainText( "Disabled" );
		await them.goto( APP + "/settings" );
		await expect( them ).toHaveURL( /login\.html/ );
		await context.close();
		await deleteUser( page, "cy-first" );
	} );

	test( "a member has neither the page nor its data", async( { member } ) => {
		const res = await member.goto( APP + "/users" );
		expect( res.status() ).toBe( 403 );
		expect( ( await member.request.get( "/__bxagents/users" ) ).status() ).toBe( 403 );
	} );
} );

test.describe( "My profile", () => {
	test( "opens from the name in the header; changes the name, makes a token shown once, and revokes it", async( { page, browser, errors } ) => {
		const first = await addUser( page, "cy-profile" );
		const context = await browser.newContext( { storageState: { cookies: [], origins: [] } } );
		const them = await context.newPage();
		await signIn( them, "cy-profile", first );
		await them.fill( "#current", first );
		await them.fill( "#next", "their own password" );
		await them.fill( "#again", "their own password" );
		await them.click( "button[type=submit]" );
		await them.click( "#whoAmI" );
		await expect( them ).toHaveURL( /\/chat\/profile$/ );
		await expect( them.locator( "#myName" ) ).toHaveValue( "Cy cy-profile" );
		await them.fill( "#myName", "Cyrus" );
		await them.getByRole( "button", { name: "Save", exact: true } ).click();
		await expect( them.locator( "#whoAmI" ) ).toHaveText( "Cyrus" );

		await expect( them.getByRole( "combobox", { name: "Scope" } ) ).toBeHidden();
		await them.getByRole( "textbox", { name: "Token name" } ).fill( "laptop" );
		await them.getByRole( "button", { name: "Make a token" } ).click();
		const token = await them.locator( "code.secret" ).textContent();
		expect( token ).toMatch( /^bxa_/ );
		const asToken = await browser.newContext( { storageState: { cookies: [], origins: [] }, extraHTTPHeaders: { "x-bxagents-token": token } } );
		expect( ( await asToken.request.get( "/__bxagents/sessions" ) ).status() ).toBe( 200 );
		expect( ( await asToken.request.get( "/__bxagents/account" ) ).status() ).toBe( 403 );

		await page.goto( APP + "/access" );
		await expect( page.getByRole( "list", { name: "Tokens" } ).locator( "li" ).filter( { hasText: "laptop" } ) ).toContainText( "cy-profile" );

		await them.click( "#revokeAll" );
		await them.click( "#confirmYes" );
		await expect( them.getByRole( "list", { name: "Tokens" } ) ).toContainText( "revoked" );
		expect( ( await asToken.request.get( "/__bxagents/sessions" ) ).status() ).toBe( 401 );

		await them.fill( "#passwordNow", "their own password" );
		await them.fill( "#passwordNext", "another password" );
		await them.fill( "#passwordAgain", "not the same one" );
		await them.getByRole( "button", { name: "Change the password" } ).click();
		await expect( them.getByText( "The two new passwords are not the same." ) ).toBeVisible();
		await them.fill( "#passwordAgain", "another password" );
		await them.getByRole( "button", { name: "Change the password" } ).click();
		await expect( them.locator( ".toast" ).filter( { hasText: "signed out everywhere else" } ) ).toBeVisible();
		await them.reload();
		await expect( them.locator( "#myName" ) ).toHaveValue( "Cyrus" );

		await asToken.close();
		await context.close();
		await deleteUser( page, "cy-profile" );
		expect( errors ).toEqual( [] );
	} );

	test( "signs out with a button, and a link cannot do it", async( { page, browser } ) => {
		const first = await addUser( page, "cy-out" );
		const context = await browser.newContext( { storageState: { cookies: [], origins: [] } } );
		const them = await context.newPage();
		await signIn( them, "cy-out", first );
		await them.fill( "#current", first );
		await them.fill( "#next", "their own password" );
		await them.fill( "#again", "their own password" );
		await them.click( "button[type=submit]" );
		await expect( them.locator( "#signOut" ) ).toBeVisible();
		await them.goto( APP + "/logout" );
		await them.goto( APP + "/settings" );
		await expect( them.locator( "#whoAmI" ) ).toBeVisible();
		await them.click( "#signOut" );
		await expect( them ).toHaveURL( /login\.html/ );
		await them.goto( APP + "/settings" );
		await expect( them ).toHaveURL( /login\.html/ );
		await context.close();
		await deleteUser( page, "cy-out" );
	} );
} );
