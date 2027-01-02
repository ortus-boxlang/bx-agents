/**
 * Gives a served agent its people, over the same HTTP a person would use: the admin the gateway seeds signs in and adds each one,
 * who then replaces the first password. What the dev agent, the browser tests and the demos sign in with.
 */

/** The password of every development and demo account. Never use it anywhere else. */
export const PASSWORD = "demo-password";

/**
 * A browser without the browser: keeps the session cookie and posts forms and JSON as the web app does.
 *
 * @param {string} chat The web app's address, without a slash at the end
 * @returns {{ form: Function, api: Function }} form( path, fields ) and api( path, body )
 */
function visitor( chat ) {
	const origin = new URL( chat ).origin;
	const cookies = new Map();
	const call = async( url, init = {} ) => {
		const res = await fetch( url, { ...init, redirect: "manual", headers: { ...init.headers, Cookie: [ ...cookies ].map( c => c.join( "=" ) ).join( "; " ) } } );
		res.headers.getSetCookie().forEach( line => {
			const [
				name,
				...value
			] = line.split( ";" )[ 0 ].split( "=" );
			cookies.set( name.trim(), value.join( "=" ) );
		} );
		return res;
	};
	return {
		form : ( path, fields ) => call( chat + path, { method: "POST", body: new URLSearchParams( fields ), headers: { Origin: origin } } ),
		api  : ( path, body ) => call( origin + "/__bxagents" + path, { method: "POST", body: JSON.stringify( body ), headers: { "Content-Type": "application/json", "x-bxagents-source": "web", "x-bxagents-csrf": "1" } } )
	};
}

/**
 * Adds the people who are not there yet.
 *
 * @param {string} chat The web app's address, such as http://127.0.0.1:8780/chat
 * @param {Array<{ username: string, displayName: string, admin?: boolean }>} people Who to add
 * @param {string} [admin] The admin the gateway seeds
 * @returns {Promise<void>}
 */
export async function addPeople( chat, people, admin = "ada" ) {
	const boss = visitor( chat );
	await boss.form( "/login", { username: admin, password: PASSWORD } );
	for ( const person of people ) {
		const first = "until-first-sign-in";
		const added = await boss.api( "/users/add", { ...person, password: first } );
		if ( added.status === 409 ) {
			// there from an earlier run
			continue;
		}
		if ( !added.ok ) {
			throw new Error( "Could not add " + person.username + ": " + added.status + " " + await added.text() );
		}
		const them = visitor( chat );
		await them.form( "/login", { username: person.username, password: first } );
		const changed = await them.form( "/password", { current: first, next: PASSWORD, again: PASSWORD } );
		const to = changed.headers.get( "location" ) || "";
		if ( changed.status !== 302 || to.includes( "problem=" ) ) {
			throw new Error( "Could not set the password of " + person.username + ": " + changed.status + " " + to );
		}
	}
}
