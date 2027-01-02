/**
 * Records the Decisions walkthrough: routing, the guard and its approval, the Decisions pages, the audit log and the CLI.
 * The helpers, the cards and the frame recorder are those of ../trailer/capture.js. Scenes last as long as their narration.
 *
 *   NODE_PATH=$(npm root -g) node capture.js --url=http://127.0.0.1:8791 --out=out [--terminal=out/terminal.txt]
 *
 * Writes out/shots/*.png, out/picture.mp4 and out/timeline.json. Run it on a fresh data home (signs in as ada).
 */
const { chromium } = require( "playwright" );
const fs = require( "fs" );
const args = Object.fromEntries( process.argv.slice( 2 ).map( a => a.replace( /^--/, "" ).split( "=" ) ) );
const base = ( args.url || "http://127.0.0.1:8791" ).replace( /\/$/, "" );
const app = base + "/chat/";
const out = args.out || "out";
const shots = out + "/shots";
fs.mkdirSync( shots, { recursive: true } );
const scenes = JSON.parse( fs.readFileSync( __dirname + "/scenes.json", "utf8" ) )
		.map( s => ( { ...s, seconds: s.card ? s.seconds : JSON.parse( fs.readFileSync( out + "/" + s.id + ".json", "utf8" ) ).seconds } ) );
// A scene may ask for more room: `lead` and `tail` (seconds of picture before and after the voice), `pace` (a slower cursor and typing).
// `card` scenes are a drawn card with no voice and a fixed `seconds`.
const terminalText = fs.existsSync( args.terminal || out + "/terminal.txt" ) ? fs.readFileSync( args.terminal || out + "/terminal.txt", "utf8" ) : "";
const sleep = ms => new Promise( r => setTimeout( r, ms ) );
let LEAD = 300;        // the voice starts this long after the scene does (the scene's `lead`, read by mix.bxs from timeline.json)
let TAIL = 700;        // quiet at the end of a scene
let pace = 1;          // 1 is normal; a scene with `pace` 1.6 moves and types slower

// A cursor dot, since a recording shows none, and the scene caption as a pill at the top
const overlay = () => {
	const start = () => {
		if ( document.getElementById( "__cur" ) || !document.body ) { return; }
		const st = document.createElement( "style" );
		st.textContent = "#__cur{position:fixed;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(20,20,20,.35);border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.5);z-index:2147483647;pointer-events:none;transition:transform .05s linear,width .12s,height .12s,margin .12s}"
			+ "#__cur.dn{width:30px;height:30px;margin:-15px 0 0 -15px;background:rgba(15,118,110,.55)}"
			+ "#__cap{position:fixed;left:50%;top:14px;transform:translate(-50%,-8px);opacity:0;z-index:2147483646;pointer-events:none;background:rgba(12,18,24,.86);color:#fff;font:600 15px/1.2 Inter,system-ui,sans-serif;padding:9px 18px;border-radius:999px;letter-spacing:.01em;transition:opacity .35s,transform .35s;white-space:nowrap;box-shadow:0 4px 18px rgba(0,0,0,.3)}"
			+ "#__cap.on{opacity:1;transform:translate(-50%,0)}";
		document.head.appendChild( st );
		const cur = document.createElement( "div" ); cur.id = "__cur"; cur.style.transform = "translate(-60px,-60px)"; document.body.appendChild( cur );
		const cap = document.createElement( "div" ); cap.id = "__cap"; document.body.appendChild( cap );
		window.addEventListener( "mousemove", e => { cur.style.transform = "translate(" + e.clientX + "px," + e.clientY + "px)"; }, true );
		window.addEventListener( "mousedown", () => cur.classList.add( "dn" ), true );
		window.addEventListener( "mouseup", () => cur.classList.remove( "dn" ), true );
		let shown = "";
		setInterval( () => {
			let want = ""; try { want = window.top.sessionStorage.getItem( "__trailerCaption" ) || ""; } catch ( e ) { want = sessionStorage.getItem( "__trailerCaption" ) || ""; }
			if ( window.top !== window ) { cap.style.display = "none"; return; }
			if ( want === shown ) { return; }
			shown = want;
			if ( !want ) { cap.classList.remove( "on" ); return; }
			cap.classList.remove( "on" );
			setTimeout( () => { cap.textContent = want; cap.classList.add( "on" ); }, 180 );
		}, 120 );
	};
	if ( document.readyState === "loading" ) { document.addEventListener( "DOMContentLoaded", start ); } else { start(); }
};

( async () => {
	const browser = await chromium.launch( { args: [ "--trace", "off" ] } ).catch( () => chromium.launch() );
	const ctx = await browser.newContext( { viewport: { width: 1360, height: 850 } } );
	ctx.setDefaultTimeout( 4000 );
	await ctx.addInitScript( overlay );
	const p = await ctx.newPage();
	// The picture is the page's own screencast, each frame stamped with the time the browser drew it. Playwright's recordVideo drifts
	// (about 7 percent slow under load), which would put the voice out of step with the scenes; stamped frames cannot.
	const frames = [];
	fs.rmSync( out + "/frames", { recursive: true, force: true } );
	fs.mkdirSync( out + "/frames", { recursive: true } );
	const cdp = await ctx.newCDPSession( p );
	cdp.on( "Page.screencastFrame", async f => {
		const n = frames.length;
		frames.push( { ts: f.metadata.timestamp * 1000, file: "f" + String( n ).padStart( 6, "0" ) + ".jpg" } );
		fs.writeFileSync( out + "/frames/" + frames[ n ].file, Buffer.from( f.data, "base64" ) );
		cdp.send( "Page.screencastFrameAck", { sessionId: f.sessionId } ).catch( () => {} );
	} );
	await p.setContent( "<body style='margin:0;background:#0b1217'></body>" );
	await cdp.send( "Page.startScreencast", { format: "jpeg", quality: 88, everyNthFrame: 1 } );
	await sleep( 300 );
	const t0 = Date.now();
	const timeline = [];
	let sceneStart = 0, budget = 0;
	const shot = name => p.screenshot( { path: shots + "/" + name + ".png" } );
	/** a screenshot without the caption pill (the poster) */
	const shotClean = async name => {
		await p.evaluate( () => { const c = document.getElementById( "__cap" ); if ( c ) { c.style.visibility = "hidden"; } } );
		await sleep( 400 );
		await shot( name );
		await p.evaluate( () => { const c = document.getElementById( "__cap" ); if ( c ) { c.style.visibility = ""; } } );
	};
	/** wait until `frac` of the scene's narration (after the lead) has passed */
	const at = async frac => { const due = sceneStart + LEAD + frac * ( budget - LEAD ); const wait = due - Date.now(); if ( wait > 0 ) { await sleep( wait ); } };
	let target = p;           // the page, or the phone frame
	const place = async loc => {
		const box = await loc.first().boundingBox( { timeout: 2500 } ).catch( () => null );
		if ( !box ) { return null; }
		return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
	};
	let off = { x: 0, y: 0 };
	/** glide the cursor to an element, then click it */
	const click = async loc => {
		await loc.first().scrollIntoViewIfNeeded( { timeout: 2500 } ).catch( () => {} );
		const c = await place( loc );
		if ( !c ) { console.warn( "click: not found " + loc ); return false; }
		await p.mouse.move( c.x + off.x, c.y + off.y, { steps: Math.round( 14 * pace ) } );
		await sleep( 120 * pace );
		await p.mouse.down(); await sleep( 70 ); await p.mouse.up();
		return true;
	};
	const glide = async loc => { const c = await place( loc ); if ( c ) { await p.mouse.move( c.x + off.x, c.y + off.y, { steps: Math.round( 14 * pace ) } ); } };
	const typeInto = async ( loc, text, delay = 38 ) => { await click( loc ); await loc.first().pressSequentially( text, { delay: delay * pace } ); };
	const go = async hash => { await p.evaluate( h => { window.location.hash = h; }, hash ); await sleep( 700 ); };
	const scroll = async ( dy, steps = 8 ) => { for ( let i = 0; i < steps; i++ ) { await p.mouse.wheel( 0, dy / steps ); await sleep( 60 ); } };
	const idle = async () => { await p.locator( "#stopBtn" ).waitFor( { state: "hidden", timeout: 30000 } ).catch( () => {} ); };
	const ask = async text => {
		await typeInto( p.locator( "#input" ), text, 32 );
		await sleep( 250 );
		await click( p.locator( "#sendBtn" ) );
	};

	// A page of cards drawn by the capture itself (the terminal, the closing card), served on the app's own address so nothing leaves it
	const card = ( title, body ) => `<!doctype html><meta charset=utf-8><title>${title}</title><style>
		body{margin:0;height:100vh;display:grid;place-items:center;background:#0b1217;color:#e8f1f2;font:16px/1.5 Inter,system-ui,sans-serif}
		.term{width:1040px;background:#0f1b22;border:1px solid #23363f;border-radius:12px;box-shadow:0 20px 60px rgba(0,0,0,.5);overflow:hidden}
		.bar{display:flex;gap:8px;padding:12px 16px;background:#16262e}.bar i{width:12px;height:12px;border-radius:50%;background:#35505c;display:block}
		pre{margin:0;padding:22px 26px;font:15px/1.55 "JetBrains Mono",ui-monospace,Menlo,monospace;color:#cfe3e6;white-space:pre-wrap;min-height:560px}
		.p{color:#2dd4bf}.d{color:#7b97a1}
		.end{text-align:center}.end h1{font-size:64px;margin:0 0 6px;letter-spacing:-.02em}.end p{color:#9bb4bb;font-size:22px;margin:0 0 34px}
		.cmd{display:inline-block;font:600 34px "JetBrains Mono",ui-monospace,monospace;color:#05201c;background:#2dd4bf;padding:16px 34px;border-radius:14px}
		.url{margin-top:30px;font-size:22px;color:#cfe3e6}.url b{color:#2dd4bf}
	</style>${body}`;
	await ctx.route( "**/__trailer/terminal", r => r.fulfill( { contentType: "text/html", body: card( "Terminal", `<div class=term><div class=bar><i></i><i></i><i></i></div><pre id=t></pre></div>
		<script>const lines=${JSON.stringify( terminalText )};const t=document.getElementById("t");let i=0;(function tick(){if(i<lines.length){const n=Math.min(lines.length,i+(lines[i]==="\\n"?1:3));t.innerHTML=render(lines.slice(0,n));i=n;setTimeout(tick,14);}})();
		function render(s){return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").split("\\n").map(l=>l.startsWith("$ ")?'<span class=p>$</span> '+l.slice(2):l.startsWith("#")?'<span class=d>'+l+'</span>':l).join("\\n");}</script>` ) } ) );
	const asset = f => "data:image/svg+xml;base64," + fs.readFileSync( __dirname + "/../../../../docs/assets/" + f ).toString( "base64" );
	const logo = asset( "bxagents-logo-full-dark.svg" ), boxlang = asset( "ecosystem/boxlang.svg" );
	// The intro and closing cards: the full logo on the site's dark ground, and "Powered by BoxLang". Elements fade in one after another, the card fades out at `fade` seconds.
	const brand = ( inner, fade ) => card( "BxAgents", `<style>#__cap{display:none!important}
		body{background:radial-gradient(ellipse 70% 60% at 50% 38%,#12303a 0%,#0b1217 70%)}
		.c{text-align:center;width:100%}.c img.logo{width:700px;display:block;margin:0 auto}
		.in{opacity:0;transform:translateY(10px);animation:in .9s ease forwards}@keyframes in{to{opacity:1;transform:none}}
		.eyebrow{font:600 20px Inter,system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#2dd4bf;margin:44px 0 10px}
		.tag{font:700 52px/1.15 Inter,system-ui,sans-serif;letter-spacing:-.02em;margin:0}.tag b{background:linear-gradient(90deg,#00dbff,#00edb9);-webkit-background-clip:text;color:transparent}
		.pw{position:absolute;left:0;right:0;bottom:46px;display:flex;align-items:center;justify-content:center;gap:12px;font:500 20px Inter,system-ui,sans-serif;color:#9bb4bb}.pw img{height:38px}.pw b{color:#e8f1f2;font-weight:700}
		.site{font:700 56px Inter,system-ui,sans-serif;letter-spacing:-.01em;margin:36px 0 26px;color:#fff}
		.cmd2{display:inline-block;font:600 34px "JetBrains Mono",ui-monospace,monospace;color:#05201c;background:#2dd4bf;padding:14px 34px;border-radius:14px}
		.gh{margin-top:28px;font:500 22px Inter,system-ui,sans-serif;color:#9bb4bb}
		body{animation:out 1s ease ${fade}s forwards}@keyframes out{to{opacity:0}}
	</style>${inner}<div class="pw in" style="animation-delay:1.6s">Powered by <img src="${boxlang}" alt=""><b>BoxLang</b></div>` );
	await ctx.route( "**/__trailer/intro", r => r.fulfill( { contentType: "text/html", body: brand( `<div class=c><img class="logo in" src="${logo}" alt="BxAgents">
		<div class="eyebrow in" style="animation-delay:.8s">Decisions in BxAgents</div><h1 class="tag in" style="animation-delay:1.2s">The right answer, and a <b>person</b> when it matters.</h1></div>`, 4.1 ) } ) );
	await ctx.route( "**/__trailer/end*", r => r.fulfill( { contentType: "text/html", body: brand( `<div class=c><img class="logo in" src="${logo}" alt="BxAgents" style="width:560px">
		<div class="site in" style="animation-delay:.8s">bxagents.ai</div><div class="cmd2 in" style="animation-delay:1.4s">bxAgents decide</div>
		<div class="gh in" style="animation-delay:2s">github.com/ortus-boxlang/bx-agents</div></div>`, Number( new URL( r.request().url() ).searchParams.get( "fade" ) || 12 ) ) } ) );
	await ctx.route( "**/__trailer/phone", r => r.fulfill( { contentType: "text/html", body: card( "Phone", `<style>#__cap{top:auto!important;bottom:16px}.ph{position:relative;width:390px;height:780px;border:12px solid #1c2a31;border-radius:46px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.6);background:#fff}.ph iframe{width:390px;height:780px;border:0}
		.side{position:absolute;left:calc(50% + 260px);top:50%;transform:translateY(-50%);width:300px;color:#cfe3e6;font-size:20px;line-height:1.6}.side b{color:#2dd4bf}</style>
		<div class=ph><iframe id=f src="/chat/#/chat"></iframe></div>
		<div class=side><b>390 px wide</b><br>Menu drawer<br>44 px touch targets<br>Visible focus<br>Skip link</div>` ) } ) );

	const page = async name => { await click( p.locator( 'a[data-page="' + name + '"]' ) ); await sleep( 500 ); };
	const tab = async name => { await click( p.getByText( name, { exact: true } ).last() ); await sleep( 400 ); };
	const signIn = async () => {
		await p.goto( app + "login.html" );
		await p.fill( "#username", "ada" ); await p.fill( "#password", "demo-password" ); await p.click( "button[type=submit]" );
		await p.waitForSelector( "#navList a", { timeout: 20000 } );
	};
	const answered = async () => { await sleep( 900 ); await idle(); await sleep( 500 ); };

	const actions = {
		async intro() {
			await p.goto( base + "/__trailer/intro" );
			await sleep( 2600 ); await shot( "poster-intro" );
		},
		async hook() {
			await signIn();
			await sleep( 300 );
			await at( 0.55 ); await page( "decisions" );
		},
		async router() {
			await page( "chat" );
			await at( 0.12 ); await ask( "hello" ); await answered();
			await at( 0.45 ); await ask( "Where is my invoice?" ); await answered(); await shot( "billing" );
			await at( 0.75 ); await ask( "Compare standard and express shipping" ); await answered(); await shot( "planner" );
		},
		async guard() {
			await at( 0.10 ); await ask( "Refund order 48213" );
			await p.waitForSelector( ".approval", { timeout: 20000 } );
			await sleep( 500 ); await shot( "approval" ); await shotClean( "poster" );
			await at( 0.55 ); await glide( p.locator( ".approval" ) );
			await at( 0.88 ); await click( p.getByRole( "button", { name: "Approve", exact: true } ) );
			await answered(); await shot( "approved" );
		},
		async rules() {
			await page( "decisions" ); await tab( "Guard" ); await shot( "guard-tab" );
			await at( 0.45 ); await glide( p.getByText( "Ask a person from" ) );
			await at( 0.75 ); await glide( p.getByText( "Shadow mode" ) );
		},
		async routes() {
			await tab( "Router" ); await shot( "router-tab" );
			await at( 0.30 ); await glide( p.getByText( "Invoices, charges and payments" ) );
			await at( 0.70 ); await glide( p.getByRole( "button", { name: "Save" } ) );
		},
		async tryit() {
			await tab( "Try it" );
			await typeInto( p.locator( '[x-model="text"]' ), "I forgot my password and need it reset today.", 22 );
			await typeInto( p.locator( '[x-model="question"]' ), "Is this about an account password?", 22 );
			await glide( p.locator( '[x-model="compare"]' ) );
			await click( p.getByRole( "button", { name: "Ask", exact: true } ) );
			await sleep( 1500 ); await scroll( 400 ); await shot( "try-it" );
		},
		async review() {
			await scroll( -600 ); await tab( "Review" ); await shot( "review" );
			await at( 0.45 ); await click( p.getByRole( "button", { name: "Correct", exact: true } ) );
			await at( 0.65 ); await page( "audit" ); await shot( "audit" );
		},
		async terminal() {
			await p.goto( base + "/__trailer/terminal" );
			await sleep( 3500 ); await shot( "terminal" );
		},
		async end() {
			await p.goto( base + "/__trailer/end?fade=" + ( s0.seconds - 1.2 ) );
		}
	};
	let s0 = null;

	for ( const s of scenes ) {
		s0 = s;
		sceneStart = Date.now();
		LEAD = s.card ? 0 : Math.round( ( s.lead ?? 0.3 ) * 1000 );
		TAIL = s.card ? 0 : Math.round( ( s.tail ?? 0.7 ) * 1000 );
		pace = s.pace || 1;
		budget = s.seconds * 1000 + LEAD;
		await p.evaluate( c => { try { sessionStorage.setItem( "__trailerCaption", c ); } catch ( e ) {} }, s.caption ).catch( () => {} );
		const startMs = sceneStart - t0;
		try { await actions[ s.id ](); } catch ( e ) { console.warn( s.id + ": " + e.message.split( "\n" )[ 0 ] ); }
		const need = budget + TAIL;
		const spent = Date.now() - sceneStart;
		if ( spent < need ) { await sleep( need - spent ); }
		else { console.warn( s.id + ": actions ran " + ( spent - need ) + " ms longer than the narration" ); }
		timeline.push( { id: s.id, startMs, endMs: Date.now() - t0, seconds: s.seconds, lead: LEAD / 1000, card: !!s.card } );
	}
	fs.writeFileSync( out + "/timeline.json", JSON.stringify( timeline, null, 2 ) );
	const endWall = t0 + timeline[ timeline.length - 1 ].endMs;
	await cdp.send( "Page.stopScreencast" ).catch( () => {} );
	await ctx.close();
	await browser.close();
	// frames to a picture: every frame is held until the next one; time zero is t0
	const list = [];
	let start = 0;
	while ( start + 1 < frames.length && frames[ start + 1 ].ts <= t0 ) { start++; }
	for ( let i = start; i < frames.length; i++ ) {
		const from = Math.max( frames[ i ].ts, t0 );
		const to = i + 1 < frames.length ? Math.min( frames[ i + 1 ].ts, endWall ) : endWall;
		if ( to > from ) { list.push( "file '" + out + "/frames/" + frames[ i ].file + "'\nduration " + ( ( to - from ) / 1000 ).toFixed( 3 ) ); }
	}
	list.push( "file '" + out + "/frames/" + frames[ frames.length - 1 ].file + "'" );
	fs.writeFileSync( out + "/frames.txt", list.join( "\n" ) + "\n" );
	require( "child_process" ).execFileSync( "ffmpeg", [ "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", out + "/frames.txt", "-vf", "fps=25,format=yuv420p", "-c:v", "libx264", "-crf", "26", "-preset", "medium", "-an", out + "/picture.mp4" ] );
	console.log( "frames " + frames.length );
	console.log( JSON.stringify( timeline.map( t => t.id + " " + t.startMs ) ) );
} )();
