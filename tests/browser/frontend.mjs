#!/usr/bin/env node
/**
 * The frontend on real WordPress pages (Q-027 part b): measured behaviour, not source reading.
 *
 *     node tests/browser/frontend.mjs     # exits 1 on any failure
 *
 * Needs a site, WP-CLI and Playwright; see tests/browser/lib.mjs for the environment
 * (NOVAMOTION_URL, _WP_PATH, _MYSQL_SOCKET, _ADMIN, PLAYWRIGHT_MODULE). Builds throw-away
 * draft pages from Elementor data and deletes them at the end.
 *
 * Every setting key and value here comes from the PHP that defines it (EntranceTab,
 * InteractionTab, ScrollTab, ScrollEffects, Module, Widgets/AnimatedText), and before any
 * motion is asserted the page HTML must carry the data-nm-* attribute the setting writes:
 * a wrong key fails loudly instead of passing as "nothing moved".
 *
 * Tests: entrances play (one preset per free group + Split Text); no flash for entrances and
 * Animated Text (each with a control run that must count flash frames); reduced motion; "Turn
 * off on mobile"; Timeline order; Scroll Effects (D-66: Vertical at speed 1 = 100 px per pass);
 * Sticky; Hover; Animated Text's five effects; Animated Text never shown without its stylesheet
 * (slow CSS, slowed CPU, with a control); a Target Selector and a Sticky boundary that are not CSS
 * (the motion after them still runs). Each: no console errors.
 */
import fs from 'node:fs';
import path from 'node:path';
import { wp, launch, login, tempPage, cleanup, overrideOption, trackFile, watchFlash, readFlash, WP_PATH } from './lib.mjs';

let failed = 0;
const ok = ( cond, what, extra = '' ) => {
	console.log( ( cond ? '  ok    ' : '  FAIL  ' ) + what + ( cond ? '' : ' ' + extra ) );
	if ( ! cond ) failed++;
};
const info = ( s ) => console.log( '        ' + s );

// ── page builders ───────────────────────────────────────────────────────────
const widget = ( id, widgetType, s ) => ( { id, elType: 'widget', widgetType, isInner: false, settings: Object.assign( { _element_id: 't-' + id }, s ), elements: [] } );
const heading = ( id, s, title = 'Heading ' + id ) => widget( id, 'heading', Object.assign( { title, header_size: 'h2' }, s ) );
const box = ( id, s, elements ) => ( { id, elType: 'container', isInner: false, settings: Object.assign( { content_width: 'full', _element_id: 't-' + id }, s ), elements } );
const spacer = ( id, px ) => box( id, { min_height: { unit: 'px', size: px, sizes: [] } }, [] );
const reveal = ( effect, o = {} ) => Object.assign( { nm_type: 'reveal', nm_effect: effect, nm_duration: 0.8, nm_delay: 0.5 }, o );
const atext = ( id, effect, o = {} ) => widget( id, 'nm-animated-text', Object.assign( { effect, before_text: 'We build', rotating_text: 'alpha\nbravo\ncharlie', animated_text: 'amazing websites', after_text: 'that grow.' }, o ) );
const MOBILE_OFF = { nm_mobile_off: 'yes' };

// ── in-page recorder (from document start, every frame) ────────────────────
// Per element: visible?, lowest opacity of it and its descendants, any transform / filter /
// clip-path left on it or its descendants. "final" = visible, opaque, nothing posed.
const REC = ( ids ) => `(()=>{
	const ids=${ JSON.stringify( ids ) }, t0=performance.now(); window.__rec={}; ids.forEach((i)=>window.__rec[i]=[]);
	const idm=(m)=>{ try{ const d=new DOMMatrix(m); return Math.abs(d.a-1)<.01&&Math.abs(d.d-1)<.01&&Math.abs(d.b)<.01&&Math.abs(d.c)<.01&&Math.abs(d.e)<.05&&Math.abs(d.f)<.05; }catch(e){ return true; } };
	const tick=()=>{
		const t=performance.now()-t0;
		ids.forEach((id)=>{
			const el=document.getElementById(id); if(!el) return;
			let minOp=1,tf=false,flt=false,clip=false;
			[el,...el.querySelectorAll('*')].forEach((x)=>{
				const cs=getComputedStyle(x);
				minOp=Math.min(minOp,+cs.opacity);
				if(cs.transform!=='none'&&!idm(cs.transform))tf=true;
				if(cs.filter!=='none'&&!/^blur\\(0(px)?\\)$/.test(cs.filter))flt=true;
				// Split Text keeps a 1px visually-hidden copy of the text for screen readers (clip-path: inset(50%)): not a pose.
				const sr=cs.position==='absolute'&&parseFloat(cs.width)<=1&&parseFloat(cs.height)<=1;
				if(!sr&&cs.clipPath!=='none'&&!/^inset\\([0 %px.]+\\)$/.test(cs.clipPath))clip=true;
			});
			const vis=getComputedStyle(el).visibility!=='hidden';
			window.__rec[id].push({t,vis,minOp,tf,flt,clip,fin:vis&&minOp>=.99&&!tf&&!flt&&!clip});
		});
		requestAnimationFrame(tick);
	};
	requestAnimationFrame(tick);
})();`;

async function visit( browser, url, { ctx = {}, ids = [], wait = 3500, before, after } = {} ) {
	const c = await browser.newContext( Object.assign( { viewport: { width: 1280, height: 800 } }, ctx ) );
	await login( c );
	const p = await c.newPage();
	const logs = [];
	p.on( 'console', ( m ) => [ 'error', 'warning' ].includes( m.type() ) && ! /favicon/.test( m.text() + ( m.location().url || '' ) ) && logs.push( m.text() ) );
	p.on( 'pageerror', ( e ) => logs.push( e.message ) );
	if ( ids.length ) await p.addInitScript( REC( ids ) );
	if ( before ) await before( p );
	await p.goto( url );
	if ( after ) await after( p );
	else await p.waitForTimeout( wait );
	const rec = ids.length ? await p.evaluate( () => window.__rec ) : null;
	return { p, c, logs, rec, close: () => c.close() };
}

// The attribute on the element, or on the one descendant that carries it (Animated Text puts it on an inner wrapper).
const attr = ( p, id, name ) => p.evaluate( ( [ i, n ] ) => {
	const el = document.getElementById( i );
	return el?.getAttribute( n ) ?? el?.querySelector( '[' + n + ']' )?.getAttribute( n ) ?? null;
}, [ id, name ] );
async function mustAttr( p, id, name, re ) {
	const v = await attr( p, id, name );
	ok( null !== v && re.test( v ), `#${ id } carries ${ name } (${ re })`, `got ${ JSON.stringify( v ) }` );
	return v;
}
const noErrors = ( logs, what ) => ok( 0 === logs.length, `${ what }: no console errors or warnings`, JSON.stringify( logs ) );
const lastOf = ( fr ) => fr[ fr.length - 1 ];

// ── tests ───────────────────────────────────────────────────────────────────
const tests = [];
const test = ( name, fn ) => tests.push( [ name, fn ] );

/** One preset per free group (EntranceTab: Vocabulary groups fade, zoom, blur, 3d, rotate, clip) + Split Text. */
const ENTRANCES = [
	[ 'fade', 'fade-up', 'data-nm-motion' ],
	[ 'zoom', 'zoom', 'data-nm-motion' ],
	[ 'blur', 'blur-in', 'data-nm-motion' ],
	[ '3d', 'flip-up', 'data-nm-motion' ],
	[ 'rotate', 'rotate-in', 'data-nm-motion' ],
	[ 'clip', 'clip', 'data-nm-motion' ],
	[ 'split', 'fade-up', 'data-nm-split' ],
];
const entranceEl = ( [ group, effect ] ) => ( 'split' === group
	? heading( 'e-split', reveal( effect, { nm_type: 'split', nm_split_by: 'words' } ), 'Split text moves word by word' )
	: heading( 'e-' + group, reveal( effect ) ) );

test( '1. entrances play: one preset per free group + Split Text', async ( browser ) => {
	const pg = tempPage( ENTRANCES.map( entranceEl ), 'NM frontend entrances' );
	const v = await visit( browser, pg.url, { ids: ENTRANCES.map( ( e ) => 't-e-' + e[ 0 ] ), wait: 4000 } );
	for ( const [ group, effect, a ] of ENTRANCES ) {
		const id = 't-e-' + group;
		await mustAttr( v.p, id, a, /from:/ );
		const fr = v.rec[ id ];
		const start = fr.find( ( f ) => f.vis && ! f.fin );
		ok( !! start, `${ group } (${ effect }): visible in a start pose before it plays`, 'no such frame; ' + fr.length + ' frames' );
		ok( lastOf( fr ).fin, `${ group } (${ effect }): ends visible in its final pose`, JSON.stringify( lastOf( fr ) ) );
		info( `${ group }: ${ fr.length } frames; start pose ${ start ? JSON.stringify( [ start.minOp.toFixed( 2 ), start.tf, start.flt, start.clip ] ) : '-' } at ${ start ? Math.round( start.t ) : '-' } ms` );
	}
	noErrors( v.logs, 'entrances' );
	await v.close();
} );

// The flash page: an entrance each of Fade, Clip, Split Text, and the three held Animated Text effects.
const FLASH_PAGE = () => [
	heading( 'fl-a', reveal( 'fade-up' ) ),
	heading( 'fl-b', reveal( 'clip' ) ),
	heading( 'fl-c', reveal( 'fade-up', { nm_type: 'split', nm_split_by: 'words' } ), 'Split entrance on this line' ),
	atext( 'atw', 'typewriter' ),
	atext( 'ats', 'split', { split_style: 'fade', split_by: 'words' } ),
	atext( 'ath', 'highlight', { loop: '' } ),
];
// started = the runtime has taken over; sticky, because a runtime can later clear its own marks.
const sticky = ( cond ) => `(()=>{let s=false;return (el)=>{ if(${ cond })s=true; return s; };})()`;
const ENTRANCE_WATCH = {
	started: sticky( 'el.hasAttribute("style")||el.querySelector("[style]")' ),
	finished: '(el)=>{const cs=getComputedStyle(el);return cs.visibility!=="hidden"&&+cs.opacity>=.99}',
};
const FLASH_TARGETS = [
	[ 'entrance Fade Up', '#t-fl-a', ENTRANCE_WATCH, 'data-nm-motion' ],
	[ 'entrance Clip', '#t-fl-b', ENTRANCE_WATCH, 'data-nm-motion' ],
	[ 'entrance Split Text', '#t-fl-c', ENTRANCE_WATCH, 'data-nm-split' ],
	[ 'Animated Text Typewriter', '#t-atw .nm-animated-text__typed', {
		started: sticky( 'el.textContent!=="alpha"' ),
		finished: '(el)=>getComputedStyle(el).visibility!=="hidden"&&el.textContent==="alpha"',
	}, 'data-nm-animated-text' ],
	[ 'Animated Text Split', '#t-ats .nm-animated-text__split', {
		started: sticky( 'el.children.length>0' ),
		finished: '(el)=>getComputedStyle(el).visibility!=="hidden"',
	}, 'data-nm-animated-text' ],
	[ 'Animated Text Highlight', '#t-ath .nm-animated-text__shape', {
		started: sticky( 'el.querySelector("path")&&el.querySelector("path").style.strokeDashoffset!==""' ),
		finished: '(el)=>getComputedStyle(el).visibility!=="hidden"',
	}, 'data-nm-animated-text' ],
];
const flashCounts = [];

test( '2. no flash: entrances and Animated Text Typewriter / Split / Highlight (watcher + control)', async ( browser ) => {
	const pg = tempPage( FLASH_PAGE(), 'NM frontend flash' );
	const logs = [];
	for ( const [ name, selector, w, a ] of FLASH_TARGETS ) {
		const res = {};
		for ( const control of [ false, true ] ) {
			const v = await visit( browser, pg.url, {
				before: ( p ) => watchFlash( p, { selector, control, started: w.started, finished: w.finished } ),
				after: async ( p ) => {
					await p.waitForTimeout( 1200 );
				},
			} );
			if ( ! control ) await mustAttr( v.p, selector.split( ' ' )[ 0 ].slice( 1 ), a, /./ );
			res[ control ] = await readFlash( v.p );
			logs.push( ...v.logs );
			await v.close();
		}
		const [ w0, w1 ] = [ res[ false ], res[ true ] ];
		flashCounts.push( `${ name }: ${ w0.flashes }/${ w0.frames } flash frames; control ${ w1.flashes }/${ w1.frames }` );
		info( flashCounts[ flashCounts.length - 1 ] );
		ok( w0.frames > 0 && w1.frames > 0 && w0.seen > 0, `${ name }: the watcher saw the element on ${ w0.frames } frames`, JSON.stringify( [ w0, w1 ] ) );
		ok( 0 === w0.flashes, `${ name }: no frame of the finished state before the runtime (${ w0.flashes } flash frames)`, JSON.stringify( w0 ) );
		ok( w1.flashes > 0, `${ name }: control (hold stripped) counts flash frames (${ w1.flashes})`, JSON.stringify( w1 ) );
	}
	noErrors( logs, 'flash pages' );
} );

test( '3. reduced motion: final state at once, nothing moves', async ( browser ) => {
	const pg = tempPage( [
		heading( 'r-a', reveal( 'fade-up' ) ),
		heading( 'r-b', reveal( 'clip' ) ),
		heading( 'r-c', reveal( 'fade-up', { nm_type: 'split', nm_split_by: 'words' } ), 'Split under reduced motion' ),
		atext( 'r-w', 'typewriter' ),
		box( 'r-tl', { nm_type: 'timeline' }, [
			heading( 'r-t1', reveal( 'fade-up', { nm_delay: 0 } ) ),
			heading( 'r-t2', reveal( 'fade-up', { nm_delay: 0 } ) ),
		] ),
	], 'NM frontend reduced' );
	const ids = [ 't-r-a', 't-r-b', 't-r-c', 't-r-w', 't-r-t1', 't-r-t2' ];
	const v = await visit( browser, pg.url, { ctx: { reducedMotion: 'reduce' }, ids, wait: 2200, after: async ( p ) => {
		await p.waitForTimeout( 2200 );
	} } );
	await mustAttr( v.p, 't-r-a', 'data-nm-motion', /from:/ );
	await mustAttr( v.p, 't-r-c', 'data-nm-split', /from:/ );
	await mustAttr( v.p, 't-r-tl', 'data-nm-timeline', /./ );
	await mustAttr( v.p, 't-r-w', 'data-nm-animated-text', /effect: typewriter/ );
	for ( const id of ids.slice( 0, 3 ).concat( ids.slice( 4 ) ) ) {
		const fr = v.rec[ id ];
		// Under reduced motion nothing is held and nothing is posed: the element is on the page, final, from the very first frame.
		const firstFinal = fr.findIndex( ( f ) => f.fin );
		const notFinal = fr.filter( ( f ) => ! f.fin );
		ok( fr.length > 30 && 0 === firstFinal && 0 === notFinal.length, `${ id }: final from frame ${ firstFinal } (${ Math.round( fr[ firstFinal ]?.t ) } ms), ${ notFinal.length } non-final frames of ${ fr.length } over ${ Math.round( lastOf( fr ).t ) } ms`, JSON.stringify( notFinal[ 0 ] ) );
	}
	const typed = await v.p.evaluate( () => [ ...document.querySelectorAll( '#t-r-w .nm-animated-text__typed' ) ].map( ( n ) => n.textContent + '|' + getComputedStyle( n ).visibility ) );
	ok( 1 === typed.length && 'alpha|visible' === typed[ 0 ], 'typewriter: the finished first line shows, still', JSON.stringify( typed ) );
	const w = v.rec[ 't-r-w' ];
	ok( w.every( ( f ) => f.vis ), 'typewriter widget visible on every frame' );
	const typed2 = await v.p.evaluate( () => document.querySelector( '#t-r-w .nm-animated-text__typed' ).textContent );
	ok( 'alpha' === typed2, 'typewriter text unchanged after 4+ s', typed2 );
	noErrors( v.logs, 'reduced motion' );
	await v.close();
} );

test( '3b. reduced motion, Timeline set to Fade only: no frame of a child at its final state before its fade', async ( browser ) => {
	const pg = tempPage( [ box( 'rf', { nm_type: 'timeline', nm_timeline_reduced: 'fade' }, [
		heading( 'rf1', reveal( 'fade-up', { nm_duration: 0.6, nm_delay: 0 } ), 'First' ),
		heading( 'rf2', reveal( 'fade-up', { nm_duration: 0.6, nm_delay: 0 } ), 'Second' ),
	] ) ], 'NM frontend reduced fade' );
	const ids = [ 't-rf1', 't-rf2' ];
	const v = await visit( browser, pg.url, { ctx: { reducedMotion: 'reduce' }, ids, wait: 3000 } );
	await mustAttr( v.p, 't-rf', 'data-nm-timeline', /reduced: 'fade'/ );
	for ( const id of ids ) {
		const fr = v.rec[ id ];
		const firstSeen = fr.find( ( f ) => f.vis );
		ok( !! firstSeen && ! firstSeen.fin, `${ id }: the first frame it shows is not its final state (opacity ${ firstSeen?.minOp.toFixed( 2 ) })`, JSON.stringify( firstSeen ) );
		ok( ! fr.some( ( f ) => f.fin && f.t < firstSeen.t ) && lastOf( fr ).fin, `${ id }: it fades in and ends final` );
		ok( fr.filter( ( f ) => f.vis && ! f.tf ).length > 0 && ! fr.some( ( f ) => f.tf && f.vis ), `${ id }: it only fades, nothing moves` );
	}
	const [ a, b ] = ids.map( ( id ) => v.rec[ id ].find( ( f ) => f.vis && f.minOp > 0.05 )?.t ?? NaN );
	ok( b - a > 350, `the second child still waits for its turn (${ Math.round( b - a ) } ms after the first)` );
	noErrors( v.logs, 'reduced fade' );
	await v.close();
} );

test( '4. "Turn off on mobile": still at 390 px, moves at desktop', async ( browser ) => {
	const pg = tempPage( [
		heading( 'm-a', reveal( 'fade-up', MOBILE_OFF ) ),
		heading( 'm-b', reveal( 'zoom', Object.assign( { nm_type: 'split', nm_split_by: 'words' }, MOBILE_OFF ) ), 'Split off on mobile' ),
	], 'NM frontend mobile' );
	const ids = [ 't-m-a', 't-m-b' ];
	for ( const [ label, ctx ] of [ [ 'mobile 390', { viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true } ], [ 'desktop 1280', {} ] ] ) {
		const v = await visit( browser, pg.url, { ctx, ids, wait: 3500 } );
		await mustAttr( v.p, 't-m-a', 'data-nm-motion', /min-width|media/ );
		for ( const id of ids ) {
			const fr = v.rec[ id ];
			const posed = fr.filter( ( f ) => f.vis && ! f.fin ).length;
			if ( label.startsWith( 'mobile' ) ) {
				ok( fr.length > 30 && 0 === posed && lastOf( fr ).fin, `${ label } ${ id }: never in a start pose (${ posed } posed frames), ends visible`, JSON.stringify( lastOf( fr ) ) );
			} else {
				ok( posed > 0 && lastOf( fr ).fin, `${ label } ${ id }: animates (${ posed } posed frames) and ends final`, JSON.stringify( lastOf( fr ) ) );
			}
		}
		noErrors( v.logs, label );
		await v.close();
	}
} );

test( '5. a Timeline plays its children in order', async ( browser ) => {
	const pg = tempPage( [ box( 'tl', { nm_type: 'timeline' }, [
		heading( 'k1', reveal( 'fade', { nm_duration: 1, nm_delay: 0 } ), 'First' ),
		heading( 'k2', reveal( 'fade', { nm_duration: 1, nm_delay: 0 } ), 'Second' ),
		heading( 'k3', reveal( 'fade', { nm_duration: 1, nm_delay: 0 } ), 'Third' ),
	] ) ], 'NM frontend timeline' );
	const ids = [ 't-k1', 't-k2', 't-k3' ];
	const v = await visit( browser, pg.url, { ids, wait: 5000 } );
	await mustAttr( v.p, 't-tl', 'data-nm-timeline', /./ );
	const starts = ids.map( ( id ) => v.rec[ id ].find( ( f ) => f.vis && f.minOp > 0.05 )?.t ?? NaN );
	info( 'first visible (opacity > 0.05) at ms: ' + starts.map( ( s ) => Math.round( s ) ).join( ', ' ) );
	ok( starts.every( Number.isFinite ), 'every child appears', JSON.stringify( starts ) );
	ok( starts[ 0 ] < starts[ 1 ] && starts[ 1 ] < starts[ 2 ], 'children appear in order', JSON.stringify( starts ) );
	// Each child is 1 s long and starts when the one before ends: gaps of about 1000 ms (a frame's slack either way, and the first moves quickly).
	ok( starts[ 1 ] - starts[ 0 ] > 700 && starts[ 1 ] - starts[ 0 ] < 1300, `child 2 starts ${ Math.round( starts[ 1 ] - starts[ 0 ] ) } ms after child 1 (about 1000)` );
	ok( starts[ 2 ] - starts[ 1 ] > 700 && starts[ 2 ] - starts[ 1 ] < 1300, `child 3 starts ${ Math.round( starts[ 2 ] - starts[ 1 ] ) } ms after child 2 (about 1000)` );
	for ( const [ i, id ] of ids.entries() ) {
		const early = v.rec[ id ].filter( ( f ) => f.t < starts[ i ] - 5 && f.vis && f.fin ).length;
		ok( 0 === early, `${ id }: no finished frame before its turn (${ early })` );
		ok( lastOf( v.rec[ id ] ).fin, `${ id }: ends final` );
	}
	noErrors( v.logs, 'timeline' );
	await v.close();
} );

test( '6. Scroll Effects follow the scroll (Vertical, speed 1 = 100 px per pass, D-66)', async ( browser ) => {
	const pg = tempPage( [ spacer( 's1', 1600 ), heading( 'sx', { nm_scroll_fx: 'yes', nm_sfx_y: 'yes', nm_sfx_y_dir: 'up', nm_sfx_y_speed: 1, nm_sfx_y_from: 0, nm_sfx_y_to: 100 }, 'Scroll me' ), spacer( 's2', 2000 ) ], 'NM frontend scroll fx' );
	const v = await visit( browser, pg.url, { wait: 1500 } );
	await mustAttr( v.p, 't-sx', 'data-nm-scroll', /y: up 1 0 100/ );
	const measure = ( sy ) => v.p.evaluate( async ( y ) => {
		window.scrollTo( 0, y );
		await new Promise( ( r ) => setTimeout( r, 1800 ) );
		const el = document.getElementById( 't-sx' );
		const ty = new DOMMatrix( getComputedStyle( el ).transform ).f;
		const r = el.getBoundingClientRect();
		const vh = innerHeight;
		const top = r.top - ty;
		const p = ( vh - top ) / ( vh + r.height );
		return { scrollY: Math.round( scrollY ), ty, p, expected: -( Math.min( 1, Math.max( 0, p ) ) - 0.5 ) * 100 };
	}, sy );
	const geo = await v.p.evaluate( () => { const el = document.getElementById( 't-sx' ); const r = el.getBoundingClientRect(); return { top: r.top + scrollY - new DOMMatrix( getComputedStyle( el ).transform ).f, h: r.height, vh: innerHeight }; } );
	const at = ( p ) => Math.round( geo.top - geo.vh + p * ( geo.vh + geo.h ) );
	const pts = [ [ 'before the pass', 0 ], [ 'progress 0.25', at( 0.25 ) ], [ 'progress 0.5', at( 0.5 ) ], [ 'progress 0.75', at( 0.75 ) ], [ 'after the pass', geo.top + geo.h + 400 ] ];
	const got = [];
	for ( const [ label, sy ] of pts ) {
		const m = await measure( sy );
		got.push( m );
		info( `${ label }: scrollY ${ m.scrollY } progress ${ m.p.toFixed( 3 ) } translateY ${ m.ty.toFixed( 2 ) } px (expected ${ m.expected.toFixed( 2 ) })` );
		ok( Math.abs( m.ty - m.expected ) <= 4, `${ label }: translateY within 4 px of the model`, JSON.stringify( m ) );
	}
	const total = got[ 0 ].ty - got[ 4 ].ty;
	ok( Math.abs( total - 100 ) <= 6, `total travel over the whole pass is ${ total.toFixed( 1 ) } px (100 +/- 6)` );
	ok( Math.abs( got[ 2 ].ty ) <= 4, 'at rest (progress 0.5) the element is where layout puts it' );
	noErrors( v.logs, 'scroll effects' );
	await v.close();
} );

test( '7. Sticky sticks while scrolled', async ( browser ) => {
	const pg = tempPage( [ box( 'wrap', { min_height: { unit: 'px', size: 2800, sizes: [] } }, [
		spacer( 'pre', 300 ),
		heading( 'stk', { nm_sticky: 'yes', nm_sticky_offset: 20 }, 'I stick' ),
		heading( 'free', {}, 'I scroll away' ),
	] ) ], 'NM frontend sticky' );
	const v = await visit( browser, pg.url, { wait: 1500 } );
	await mustAttr( v.p, 't-stk', 'data-nm-sticky', /offset: 20/ );
	const top = ( sy ) => v.p.evaluate( async ( y ) => {
		window.scrollTo( 0, y );
		await new Promise( ( r ) => setTimeout( r, 900 ) );
		return { scrollY: Math.round( scrollY ), stk: Math.round( document.getElementById( 't-stk' ).getBoundingClientRect().top ), free: Math.round( document.getElementById( 't-free' ).getBoundingClientRect().top ) };
	}, sy );
	// Sticky keeps clear of a fixed admin bar (dom.js adminBarFixedHeight): 20 px below it.
	const bar = await v.p.evaluate( () => { const b = document.getElementById( 'wpadminbar' ); return b && 'fixed' === getComputedStyle( b ).position ? b.offsetHeight : 0; } );
	info( `admin bar: ${ bar } px` );
	const a = await top( 0 );
	const b = await top( 700 );
	const c = await top( 1400 );
	info( `tops (stk / free): at 0 ${ a.stk } / ${ a.free }; at 700 ${ b.stk } / ${ b.free }; at 1400 ${ c.stk } / ${ c.free }` );
	ok( a.stk > 250, 'before the pin the element sits at its place', JSON.stringify( a ) );
	ok( Math.abs( b.stk - 20 - bar ) <= 3 && Math.abs( c.stk - 20 - bar ) <= 3, `scrolled 700 and 1400 px it stays ${ 20 + bar } px from the top (20 + the admin bar)`, JSON.stringify( [ b, c ] ) );
	ok( c.free < b.free - 500, 'the control element (not sticky) scrolls away meanwhile', JSON.stringify( [ b, c ] ) );
	noErrors( v.logs, 'sticky' );
	await v.close();
} );

test( '8. a Hover interaction plays on pointer enter', async ( browser ) => {
	const pg = tempPage( [ box( 'hbox', { padding: { unit: 'px', top: '60', right: '60', bottom: '60', left: '60', isLinked: true } }, [
		heading( 'hv', { nm_interaction: 'hover', nm_interaction_effect: 'grow', nm_interaction_duration: 0.3 }, 'Hover me' ),
	] ) ], 'NM frontend hover' );
	const v = await visit( browser, pg.url, { wait: 1500 } );
	await mustAttr( v.p, 't-hv', 'data-nm-trigger', /^hover$/ );
	await mustAttr( v.p, 't-hv', 'data-nm-trigger-anim', /scale/ );
	const scale = () => v.p.evaluate( () => new DOMMatrix( getComputedStyle( document.getElementById( 't-hv' ) ).transform ).a );
	const before = await scale();
	await v.p.hover( '#t-hv .elementor-heading-title' );
	await v.p.waitForTimeout( 800 );
	const over = await scale();
	await v.p.mouse.move( 5, 700 );
	await v.p.waitForTimeout( 800 );
	const after = await scale();
	info( `scale before ${ before.toFixed( 3 ) }, hovering ${ over.toFixed( 3 ) }, after leaving ${ after.toFixed( 3 ) }` );
	ok( Math.abs( before - 1 ) < 0.001, 'at rest before the pointer arrives', String( before ) );
	ok( Math.abs( over - 1.05 ) < 0.005, 'pointer enter plays Grow (scale 1.05)', String( over ) );
	ok( Math.abs( after - 1 ) < 0.005, 'pointer leave plays it back', String( after ) );
	noErrors( v.logs, 'hover' );
	await v.close();
} );

/** Hidden Until Triggered on a Hover interaction; `off` adds "Turn off on mobile". */
const hiddenHover = ( id, off ) => heading( id, Object.assign( { nm_interaction: 'hover', nm_interaction_effect: 'fade', nm_interaction_duration: 0.3, nm_interaction_hidden: 'yes' }, off ? MOBILE_OFF : {} ), 'Hidden until hovered ' + id );
const opacityOf = ( p, id ) => p.evaluate( ( i ) => { const cs = getComputedStyle( document.getElementById( i ) ); return 'hidden' === cs.visibility ? -1 : +cs.opacity; }, id );
const classesOf = ( p, id ) => p.evaluate( ( i ) => document.getElementById( i ).className, id );

test( '8b. Hidden Until Triggered + Turn off on mobile: shown where the interaction is off, hidden-then-revealed where it runs', async ( browser ) => {
	const pg = tempPage( [ box( 'hb', { padding: { unit: 'px', top: '60', right: '60', bottom: '60', left: '60', isLinked: true } }, [ hiddenHover( 'hu', true ), hiddenHover( 'hc', false ) ] ) ], 'NM frontend hidden gated' );

	// A phone, and a desktop window below the mobile breakpoint (also what 200 % zoom looks like): nothing would ever reveal it.
	for ( const [ label, ctx ] of [ [ 'phone 390', { viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true } ], [ 'desktop 700', { viewport: { width: 700, height: 800 } } ] ] ) {
		const v = await visit( browser, pg.url, { ctx, ids: [ 't-hu' ], wait: 2500 } );
		await mustAttr( v.p, 't-hu', 'data-nm-trigger-anim', /media: / );
		ok( /\bnm-reveal-gated\b/.test( await classesOf( v.p, 't-hu' ) ), `${ label }: the element carries nm-reveal-gated`, await classesOf( v.p, 't-hu' ) );
		const fr = v.rec[ 't-hu' ];
		ok( fr.length > 30 && lastOf( fr ).fin && 1 === await opacityOf( v.p, 't-hu' ), `${ label }: visible after load`, JSON.stringify( lastOf( fr ) ) );
		ok( ! ( await classesOf( v.p, 't-hu' ) ).includes( 'nm-reveal-live' ), `${ label }: the interaction never started` );
		// Where the page can hover, the hold keeps it at opacity 0 until the engine has decided it has no interaction here; from then on it never goes away again.
		const shown = fr.findIndex( ( f ) => f.fin );
		ok( shown >= 0 && ! fr.slice( shown ).some( ( f ) => ! f.fin ), `${ label }: once shown it stays shown (visible from ${ Math.round( fr[ shown ]?.t ) } ms)`, JSON.stringify( fr.slice( shown ).find( ( f ) => ! f.fin ) ) );
		noErrors( v.logs, label );
		await v.close();
	}

	// Desktop: invisible until hovered, revealed by the pointer, hidden again on leave; the plain control does the same.
	const v = await visit( browser, pg.url, { wait: 1800 } );
	for ( const id of [ 't-hu', 't-hc' ] ) {
		ok( 0 === await opacityOf( v.p, id ), `desktop 1280: ${ id } is invisible at rest`, String( await opacityOf( v.p, id ) ) );
		await v.p.hover( '#' + id + ' .elementor-heading-title' );
		await v.p.waitForTimeout( 800 );
		ok( 1 === await opacityOf( v.p, id ), `desktop 1280: ${ id } is revealed on hover`, String( await opacityOf( v.p, id ) ) );
		await v.p.mouse.move( 5, 760 );
		await v.p.waitForTimeout( 800 );
		ok( 0 === await opacityOf( v.p, id ), `desktop 1280: ${ id } hides again on leave` );
	}
	ok( ( await classesOf( v.p, 't-hu' ) ).includes( 'nm-reveal-live' ) && ! ( await classesOf( v.p, 't-hc' ) ).includes( 'nm-reveal-gated' ), 'the gated element is live; the control is not gated (it behaves as before)' );

	// The window changes size: narrow shows it (the interaction is taken down), wide hides it again.
	await v.p.setViewportSize( { width: 700, height: 800 } );
	await v.p.waitForTimeout( 500 );
	ok( 1 === await opacityOf( v.p, 't-hu' ) && ! ( await classesOf( v.p, 't-hu' ) ).includes( 'nm-reveal-live' ), 'resized to 700 px: shown, no longer live', String( await opacityOf( v.p, 't-hu' ) ) );
	ok( 0 === await opacityOf( v.p, 't-hc' ), 'resized to 700 px: the control (no Turn off on mobile) stays hidden' );
	await v.p.setViewportSize( { width: 1280, height: 800 } );
	await v.p.waitForTimeout( 500 );
	ok( 0 === await opacityOf( v.p, 't-hu' ) && ( await classesOf( v.p, 't-hu' ) ).includes( 'nm-reveal-live' ), 'back to 1280 px: hidden and live again', String( await opacityOf( v.p, 't-hu' ) ) );
	await v.p.hover( '#t-hu .elementor-heading-title' );
	await v.p.waitForTimeout( 800 );
	ok( 1 === await opacityOf( v.p, 't-hu' ), 'and hover reveals it again' );
	noErrors( v.logs, 'desktop' );
	await v.close();

	// No flash: at desktop width the gated element is never seen before the interaction owns it (control run strips the hold).
	const res = {};
	for ( const control of [ false, true ] ) {
		const f = await visit( browser, pg.url, {
			before: ( p ) => watchFlash( p, { selector: '#t-hu', control, started: sticky( 'el.classList.contains("nm-reveal-live")' ), finished: '(el)=>{const cs=getComputedStyle(el);return cs.visibility!=="hidden"&&+cs.opacity>=.99}' } ),
			after: async ( p ) => p.waitForTimeout( 1200 ),
		} );
		res[ control ] = await readFlash( f.p );
		await f.close();
	}
	info( `gated hidden element: ${ res[ false ].flashes }/${ res[ false ].frames } flash frames; control ${ res[ true ].flashes }/${ res[ true ].frames }` );
	ok( res[ false ].frames > 0 && res[ true ].frames > 0, 'the watcher saw the element', JSON.stringify( res ) );
	ok( 0 === res[ false ].flashes, `no visible frame before the interaction is live (${ res[ false ].flashes })`, JSON.stringify( res[ false ] ) );
	ok( res[ true ].flashes > 0, `control (hold stripped) counts flash frames (${ res[ true ].flashes })`, JSON.stringify( res[ true ] ) );
} );

test( '9. Animated Text: each of the five effects animates', async ( browser ) => {
	const T = { smart_trigger: 'load' };
	const pg = tempPage( [
		atext( 'a-w', 'typewriter', Object.assign( { type_speed: 40, type_hold: 300, type_gap: 100, delete_speed: 20 }, T ) ),
		atext( 'a-r', 'rotate', Object.assign( { rotate_style: 'fade', rotate_hold: 500, duration: 300 }, T ) ),
		atext( 'a-s', 'split', Object.assign( { split_style: 'fade', split_by: 'words', split_stagger: 150, duration: 600 }, T ) ),
		atext( 'a-h', 'highlight', Object.assign( { loop: '', duration: 600 }, T ) ),
		atext( 'a-g', 'gradient', Object.assign( { gradient_duration: 2000 }, T ) ),
	], 'NM frontend animated text' );
	const SIG = {
		'a-w': () => document.querySelector( '#t-a-w .nm-animated-text__typed' ).textContent,
		'a-r': () => document.querySelector( '#t-a-r .nm-animated-text__word--active' )?.textContent + '|' + [ ...document.querySelectorAll( '#t-a-r .nm-animated-text__word' ) ].map( ( w ) => ( +getComputedStyle( w ).opacity ).toFixed( 1 ) ).join( ',' ),
		'a-s': () => [ ...document.querySelectorAll( '#t-a-s .nm-animated-text__split *' ) ].map( ( x ) => ( +getComputedStyle( x ).opacity ).toFixed( 2 ) ).join( ',' ),
		'a-h': () => [ ...document.querySelectorAll( '#t-a-h .nm-animated-text__shape path' ) ].map( ( x ) => Math.round( parseFloat( getComputedStyle( x ).strokeDashoffset ) || 0 ) ).join( ',' ),
		'a-g': () => getComputedStyle( document.querySelector( '#t-a-g .nm-animated-text__gradient, #t-a-g .nm-animated-text__target' ) ).backgroundPosition,
	};
	const v = await visit( browser, pg.url, { after: async ( p ) => {
		await p.evaluate( ( src ) => {
			window.__sig = {};
			const fns = Object.fromEntries( Object.entries( src ).map( ( [ k, f ] ) => [ k, eval( '(' + f + ')' ) ] ) );
			const t0 = performance.now();
			const tick = () => {
				for ( const k in fns ) ( window.__sig[ k ] ||= [] ).push( [ Math.round( performance.now() - t0 ), fns[ k ]() ] );
				requestAnimationFrame( tick );
			};
			tick();
		}, Object.fromEntries( Object.entries( SIG ).map( ( [ k, f ] ) => [ k, f.toString() ] ) ) );
		await p.waitForTimeout( 4500 );
	} } );
	const sig = await v.p.evaluate( () => window.__sig );
	for ( const [ id, effect ] of [ [ 'a-w', 'typewriter' ], [ 'a-r', 'rotate' ], [ 'a-s', 'split' ], [ 'a-h', 'highlight' ], [ 'a-g', 'gradient' ] ] ) {
		await mustAttr( v.p, 't-' + id, 'data-nm-animated-text', new RegExp( 'effect: ' + effect + '; trigger: load' ) );
		const distinct = new Set( sig[ id ].map( ( s ) => s[ 1 ] ) );
		info( `${ effect }: ${ distinct.size } distinct states over ${ sig[ id ].length } frames; first ${ JSON.stringify( sig[ id ][ 0 ][ 1 ] ) }, last ${ JSON.stringify( lastOf( sig[ id ] )[ 1 ] ) }` );
		ok( distinct.size >= 3, `${ effect }: its state changes over time (${ distinct.size } distinct states)`, JSON.stringify( [ ...distinct ].slice( 0, 6 ) ) );
	}
	const split = lastOf( sig[ 'a-s' ] )[ 1 ];
	ok( split.length > 0 && split.split( ',' ).every( ( o ) => parseFloat( o ) >= 0.99 ), 'split: every piece ends opaque', split );
	ok( /^0(,0)*$/.test( lastOf( sig[ 'a-h' ] )[ 1 ] ), 'highlight: the shape ends fully drawn (dash offset 0)', lastOf( sig[ 'a-h' ] )[ 1 ] );
	noErrors( v.logs, 'Animated Text' );
	await v.close();
} );

// ── Animated Text: never seen without its stylesheet ───────────────────────
// What the widget's layout needs is in frontend.css. A stylesheet that reaches the page after the
// widget (the footer, on a long page) leaves Rotating Words' words stacked, the Highlight shape
// 400 px tall, until it arrives. --nm-animated-text-g1 is set on :root by that stylesheet only,
// so a frame where an Animated Text exists and the variable is empty shows the widget unstyled.
const STYLED_PROBE = `(()=>{window.__at=[];const t0=performance.now();const tick=()=>{
	const el=document.querySelector('[data-nm-animated-text]');
	if(el){const hl=document.querySelector('.nm-animated-text__shape');
		window.__at.push({t:Math.round(performance.now()-t0),css:''!==getComputedStyle(document.documentElement).getPropertyValue('--nm-animated-text-g1').trim(),shapeH:hl?Math.round(hl.getBoundingClientRect().height):0});}
	requestAnimationFrame(tick);};requestAnimationFrame(tick);})();`;

// The control: take the stylesheet link out where the page prints it and add it back once the page is parsed,
// so the stylesheet is requested where the old footer link was (after the widget), not before.
const STYLE_AT_END = `(()=>{const hrefs=[];
	new MutationObserver((ms)=>{for(const m of ms)for(const n of m.addedNodes)if('novamotion-frontend-css'===n.id){hrefs.push(n.href);n.remove();}}).observe(document,{childList:true,subtree:true});
	document.addEventListener('DOMContentLoaded',()=>hrefs.forEach((h)=>{const l=document.createElement('link');l.rel='stylesheet';l.href=h;document.body.append(l);}));})();`;

/**
 * Load a page the way a slow visitor gets it (CPU slowed 6x, the stylesheet 1.5 s late) and count
 * the frames that show an Animated Text without its stylesheet. `control` moves the stylesheet to
 * the end of the page (STYLE_AT_END).
 */
async function slowLoad( browser, url, control = false ) {
	const v = await visit( browser, url, { before: async ( p ) => {
		await ( await p.context().newCDPSession( p ) ).send( 'Emulation.setCPUThrottlingRate', { rate: 6 } );
		await p.route( /frontend[^/]*\.css/, async ( r ) => {
			await new Promise( ( done ) => setTimeout( done, 1500 ) );
			await r.continue();
		} );
		if ( control ) await p.addInitScript( STYLE_AT_END );
		await p.addInitScript( STYLED_PROBE );
	}, after: async ( p ) => {
		await p.waitForTimeout( 5000 );
	} } );
	const frames = await v.p.evaluate( () => window.__at );
	const bare = frames.filter( ( f ) => ! f.css );
	await v.close();
	return { logs: v.logs, frames: frames.length, bare: bare.length, tallest: Math.max( 0, ...bare.map( ( f ) => f.shapeH ) ) };
}

const STYLE_LINK = /<link[^>]*id=['"]novamotion-frontend-css['"][^>]*>/g;
const styleLinks = ( html ) => ( { count: ( html.match( STYLE_LINK ) || [] ).length, inHead: ( html.split( '</head>' )[ 0 ].match( STYLE_LINK ) || [] ).length } );
const WIDGET_MARKUP = /<div[^>]* data-nm-animated-text=/;

test( '10. Animated Text is never shown without its stylesheet (slow CSS, slow CPU; control: stylesheet added after the page is parsed)', async ( browser ) => {
	// A site-wide feature puts the stylesheet in <head> on every page, which would hide what is measured.
	overrideOption( 'novamotion_settings', ( s ) => Object.assign( {}, s, { smooth_scroll: false, smooth_anchors: false } ) );
	const T = { smart_trigger: 'load' };
	const own = tempPage( [ 'typewriter', 'rotate', 'split', 'highlight', 'gradient' ].map( ( e ) => atext( 'u-' + e, e, T ) ), 'NM frontend animated text styled' );
	// A widget the page's own data does not name, rendered while the body prints: what a template, a popup or a header shows.
	// Elementor Free's [elementor-element] shortcode (its element cache) renders a widget from its data.
	const key = wp( 'eval', 'echo apply_filters( "elementor/element_cache/unique_id", "" );' ).split( /\s+/ ).pop();
	const embedded = ( e ) => `[elementor-element k="${ key }" data="${ Buffer.from( JSON.stringify( atext( 'v-' + e, e, T ) ) ).toString( 'base64' ) }"]`;
	const host = tempPage( [ widget( 'host', 'text-editor', { editor: '<p>' + embedded( 'rotate' ) + '</p><p>' + embedded( 'highlight' ) + '</p>' } ) ], 'NM frontend animated text host' );
	const plain = tempPage( [ heading( 'plain-h', reveal( 'fade-up' ) ) ], 'NM frontend animated text none' );

	const c = await browser.newContext();
	await login( c );
	const html = {};
	for ( const [ k, pg ] of Object.entries( { own, host, plain } ) ) html[ k ] = await ( await c.request.get( pg.url ) ).text();
	await c.close();

	const links = Object.fromEntries( Object.entries( html ).map( ( [ k, h ] ) => [ k, styleLinks( h ) ] ) );
	ok( WIDGET_MARKUP.test( html.own ) && WIDGET_MARKUP.test( html.host ), 'both pages print the widget' );
	ok( ! /"widgetType"\s*:\s*"nm-animated-text"/.test( JSON.stringify( wp( 'post', 'meta', 'get', host.id, '_elementor_data' ) ) ), 'the second page\'s own data does not name the widget' );
	ok( 1 === links.own.count && 1 === links.own.inHead, 'a page with the widget in its own data: the stylesheet once, in <head>', JSON.stringify( links.own ) );
	ok( 1 === links.host.count && 0 === links.host.inHead && html.host.search( STYLE_LINK ) < html.host.search( WIDGET_MARKUP ), 'a widget from a template: the stylesheet once, in the body, before the widget', JSON.stringify( links.host ) );
	ok( 0 === links.plain.inHead, 'a page with motion but no Animated Text: nothing added to <head>', JSON.stringify( links.plain ) );

	const res = {};
	res.own = await slowLoad( browser, own.url );
	res.ownControl = await slowLoad( browser, own.url, true );
	res.host = await slowLoad( browser, host.url );
	res.hostControl = await slowLoad( browser, host.url, true );
	for ( const [ k, r ] of Object.entries( res ) ) info( `${ k }: ${ r.bare }/${ r.frames } frames with the widget and no stylesheet (tallest unstyled Highlight shape ${ r.tallest } px)` );
	for ( const k of [ 'own', 'host' ] ) {
		ok( res[ k ].frames > 30, `${ k }: the probe saw the widget on ${ res[ k ].frames } frames`, JSON.stringify( res[ k ] ) );
		ok( 0 === res[ k ].bare, `${ k }: no frame shows the widget without its stylesheet (${ res[ k ].bare })`, JSON.stringify( res[ k ] ) );
		ok( res[ k + 'Control' ].bare > 0, `${ k }: control (stylesheet added after parsing) counts unstyled frames (${ res[ k + 'Control' ].bare })`, JSON.stringify( res[ k + 'Control' ] ) );
		noErrors( res[ k ].logs, k );
	}
} );

test( '11. selectors typed in the panel that are not CSS: the motion after them still runs, nothing stays hidden', async ( browser ) => {
	// Target Selector of an entrance and the Sticky boundary, both free text. A bad one used to throw out of the
	// start loop, so every later entrance / sticky on the page got nothing (and an entrance could stay hidden).
	const EBAD = '.card >';
	const SBAD = '#1abc';
	const pg = tempPage( [
		heading( 'ba', reveal( 'fade-up', { nm_selector: EBAD } ), 'Bad Target' ),
		heading( 'bb', reveal( 'fade-up' ), 'Valid, after it' ),
		box( 'wa', { min_height: { unit: 'px', size: 2000, sizes: [] } }, [
			spacer( 'pa', 300 ),
			heading( 'sa', { nm_sticky: 'yes', nm_sticky_offset: 20, nm_sticky_boundary: 'selector', nm_sticky_boundary_selector: SBAD }, 'Bad boundary' ),
		] ),
		box( 'wb', { min_height: { unit: 'px', size: 2000, sizes: [] } }, [
			spacer( 'pb', 300 ),
			heading( 'sb', { nm_sticky: 'yes', nm_sticky_offset: 20 }, 'Sticks after it' ),
		] ),
	], 'NM frontend bad selectors' );
	const v = await visit( browser, pg.url, { ids: [ 't-ba', 't-bb' ], wait: 4000 } );
	await mustAttr( v.p, 't-ba', 'data-nm-motion', new RegExp( 'selector: \'' + EBAD + '\'' ) );
	await mustAttr( v.p, 't-sa', 'data-nm-sticky', new RegExp( 'boundary: \'' + SBAD + '\'' ) );
	for ( const id of [ 't-ba', 't-bb' ] ) {
		const fr = v.rec[ id ];
		ok( !! fr.length, `${ id }: recorded` );
		ok( lastOf( fr ).fin, `${ id }: ends visible in its final pose`, JSON.stringify( lastOf( fr ) ) );
	}
	const bar = await v.p.evaluate( () => { const b = document.getElementById( 'wpadminbar' ); return b && 'fixed' === getComputedStyle( b ).position ? b.offsetHeight : 0; } );
	const pinned = ( wrap, id ) => v.p.evaluate( async ( [ w, i ] ) => {
		window.scrollTo( 0, document.getElementById( w ).getBoundingClientRect().top + scrollY + 700 );
		await new Promise( ( r ) => setTimeout( r, 900 ) );
		return Math.round( document.getElementById( i ).getBoundingClientRect().top );
	}, [ wrap, id ] );
	const a = await pinned( 't-wa', 't-sa' );
	const b = await pinned( 't-wb', 't-sb' );
	info( `pinned tops: bad boundary ${ a }, the Sticky after it ${ b } (admin bar ${ bar })` );
	ok( Math.abs( b - 20 - bar ) <= 3, 'the Sticky after the bad boundary pins', String( b ) );
	ok( Math.abs( a - 20 - bar ) <= 3, 'the one with the bad boundary pins within its parent', String( a ) );
	const ours = v.logs.filter( ( t ) => /is not a valid CSS selector; ignored\.$/.test( t ) );
	ok( 2 === ours.length && ours.some( ( t ) => t.includes( EBAD ) ) && ours.some( ( t ) => t.includes( SBAD ) ), 'one warning for each bad selector, naming it', JSON.stringify( v.logs ) );
	ok( 0 === v.logs.length - ours.length, 'and no other console error or warning, no page error', JSON.stringify( v.logs ) );
	await v.close();
} );

// An extension's module script printed after the frontend's (as NovaMotion Pro's is, through its
// dependency on novamotion-frontend) registers a type: the first pass must include it (N-13).
// Module scripts run while readyState is already 'interactive', so a start on readyState alone
// ran the first pass before the extension's script.
const ORDER_PROBE = `<?php
// Written by tests/browser/frontend.mjs for one run; deleted at its end.
add_action( 'wp_footer', static function () {
	if ( ! isset( $_GET['nm_order_probe'] ) ) {
		return;
	}
	echo "<script type=\\"module\\">const nm = window.novaMotion; window.__nmOrder = { firstPass: 0, ready: false, startedBefore: document.documentElement.hasAttribute( 'data-nm-started' ) }; nm.engine.register( 'nm-order-probe', { init: ( root ) => { if ( root === document ) window.__nmOrder.firstPass++; }, destroy: () => {}, order: 99 } ); nm.on( 'ready', () => { window.__nmOrder.ready = true; } );</script>";
}, 1000 );
`;

test( '12. script order: an extension\'s module script after the frontend\'s registers a type, and the first pass includes it (N-13)', async ( browser ) => {
	const mu = path.join( WP_PATH, 'wp-content', 'mu-plugins' );
	fs.mkdirSync( mu, { recursive: true } );
	trackFile( path.join( mu, 'novamotion-test-order-probe.php' ), ORDER_PROBE );
	const pg = tempPage( [ heading( 'ord', reveal( 'fade-up' ) ) ], 'NM frontend script order' );
	const v = await visit( browser, pg.url + '&nm_order_probe=1', { ids: [ 't-ord' ], wait: 3000 } );
	await mustAttr( v.p, 't-ord', 'data-nm-motion', /from:/ );
	const order = await v.p.evaluate( () => ( { ...window.__nmOrder, types: window.novaMotion.engine.types() } ) );
	info( JSON.stringify( order ) );
	ok( false === order.startedBefore, 'the extension\'s script ran before the first pass', JSON.stringify( order ) );
	ok( 1 === order.firstPass, 'the first pass started its type, once (no catch-up needed)', JSON.stringify( order ) );
	ok( true === order.ready, 'its \'ready\' listener heard the first pass', JSON.stringify( order ) );
	ok( lastOf( v.rec[ 't-ord' ] ).fin, 'the page\'s own entrance still plays to its end', JSON.stringify( lastOf( v.rec[ 't-ord' ] ) ) );
	noErrors( v.logs, 'script order' );
	await v.close();
} );

// ── run ─────────────────────────────────────────────────────────────────────
const only = process.argv[ 2 ];
const browser = await launch();
const t0 = Date.now();
try {
	for ( const [ name, fn ] of tests ) {
		if ( only && ! name.startsWith( only ) ) continue;
		console.log( `\n${ name }` );
		const before = failed;
		const t1 = Date.now();
		try {
			await fn( browser );
		} catch ( e ) {
			ok( false, 'test threw', e.stack || String( e ) );
		}
		console.log( `  -> ${ failed === before ? 'PASS' : 'FAIL' } (${ ( ( Date.now() - t1 ) / 1000 ).toFixed( 1 ) } s)` );
	}
} finally {
	await browser.close();
	cleanup();
}
console.log( `\nflash counts:\n  ${ flashCounts.join( '\n  ' ) }` );
console.log( failed ? `\n${ failed } failed (${ Math.round( ( Date.now() - t0 ) / 1000 ) } s)` : `\nall passed (${ Math.round( ( Date.now() - t0 ) / 1000 ) } s)` );
process.exit( failed ? 1 : 0 );
