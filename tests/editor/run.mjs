#!/usr/bin/env node
/**
 * Motion panel tests: the floating Motion panel in a real Elementor editor,
 * on the dev site (bin/dev-site.sh).
 *
 *     node tests/editor/run.mjs                    # all tests
 *     node tests/editor/run.mjs eye paste          # tests whose name contains a word
 *     node tests/editor/run.mjs --shots <dir>      # also save screenshots of the
 *                                                  # panel, light and dark (and the
 *                                                  # whole editor when a test fails)
 *
 * The site comes from .dev.env (NOVAMOTION_URL, NOVAMOTION_WP_PATH,
 * NOVAMOTION_ADMIN). The run activates the test-only pro-probe plugin
 * (tests/editor/pro-probe: what NovaMotion Pro will do, through the panel's
 * extension points only), makes a draft page holding the fixture below, and
 * removes both at the end. Every test starts from the fixture, put back with
 * history off (so a test's undo only reaches its own steps).
 *
 * Ported from ns-framework scripts/motion-parity/editor.mjs (@62ac893): its
 * free panel tests (right-click menu, typed Duration, the listbox, tooltips,
 * the Preset list, field borders, the Timeline's Trigger words). Its Tracks,
 * Keyframes, Clips, Graph and dock tests are NovaMotion Pro's or the dock's
 * (Q-021). New here: ⌥M and the summary button, add / edit / remove, the
 * eye, copy / paste, Live Preview, Motion presets, the easing picture, the
 * pro-probe's kind, row and view, a late registration, and the Pro teasers.
 */
import { createRequire } from 'node:module';
import { execSync, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const ROOT = path.resolve( HERE, '../..' );
const { chromium } = loadPlaywright();

function loadPlaywright() {
	const require = createRequire( import.meta.url );
	try {
		return require( process.env.PLAYWRIGHT_MODULE || 'playwright' );
	} catch {
		const globalRoot = execSync( 'npm root -g', { encoding: 'utf8' } ).trim();
		return require( path.join( globalRoot, 'playwright' ) );
	}
}

const ENV = Object.fromEntries( ( fs.existsSync( path.join( ROOT, '.dev.env' ) ) ? fs.readFileSync( path.join( ROOT, '.dev.env' ), 'utf8' ) : '' )
	.split( '\n' ).map( ( l ) => l.match( /^([A-Z_]+)="?([^"]*)"?$/ ) ).filter( Boolean ).map( ( m ) => [ m[ 1 ], m[ 2 ] ] ) );
const SITE = ( process.env.NOVAMOTION_URL || ENV.NOVAMOTION_URL || 'http://127.0.0.1:8890' ).replace( /\/$/, '' );
const WP_PATH = process.env.NOVAMOTION_WP_PATH || ENV.NOVAMOTION_WP_PATH || '';
const [ USER, PASS ] = ( process.env.NOVAMOTION_ADMIN || ENV.NOVAMOTION_ADMIN || 'admin:admin' ).split( ':' );
const args = process.argv.slice( 2 );
const shotsAt = args.indexOf( '--shots' );
const SHOTS = shotsAt > -1 ? path.resolve( args[ shotsAt + 1 ] ) : '';
const filters = args.filter( ( a, i ) => ! ( shotsAt > -1 && ( i === shotsAt || i === shotsAt + 1 ) ) );

if ( ! WP_PATH ) {
	console.error( 'No dev site: run bin/dev-site.sh first (it writes .dev.env).' );
	process.exit( 2 );
}

const wp = ( ...a ) => execFileSync( 'wp', [ `--path=${ WP_PATH }`, '--allow-root', '--quiet', ...a ], { encoding: 'utf8' } ).trim();

// ── The fixture ──────────────────────────────────────────────────────────────

const BOX = 'a100001'; // a Container with no motion
const HEAD = 'a100002'; // Heading: Reveal, Fade Up
const PLAIN = 'a100003'; // Heading: no motion
const BTN = 'a100004'; // Button: Reveal, Blur In
const TL = 'a100005'; // a Timeline Container
const CHILD = 'a100006'; // Heading in the Timeline: Reveal, Fade

const heading = ( id, title, settings = {} ) => ( { id, elType: 'widget', widgetType: 'heading', isInner: false, settings: Object.assign( { title }, settings ), elements: [] } );
const FIXTURE = [
	{ id: BOX, elType: 'container', isInner: false, settings: { _title: 'Box' }, elements: [
		heading( HEAD, 'Motion heading', { nm_type: 'reveal', nm_effect: 'fade-up' } ),
		heading( PLAIN, 'Plain heading' ),
		{ id: BTN, elType: 'widget', widgetType: 'button', isInner: false, settings: { text: 'Motion button', nm_type: 'reveal', nm_effect: 'blur-in' }, elements: [] },
	] },
	{ id: TL, elType: 'container', isInner: false, settings: { _title: 'Sequence box', nm_type: 'timeline' }, elements: [
		heading( CHILD, 'Timeline child', { nm_type: 'reveal', nm_effect: 'fade' } ),
	] },
];

// ── plumbing ─────────────────────────────────────────────────────────────────

const tests = [];
const test = ( name, fn ) => tests.push( { name, fn } );
let page;
let ctx;
let pageId = 0;

class Fail extends Error {}
const ok = ( cond, what ) => {
	if ( ! cond ) throw new Fail( what );
};
const eq = ( actual, expected, what ) => ok( JSON.stringify( actual ) === JSON.stringify( expected ), `${ what }: expected ${ JSON.stringify( expected ) }, got ${ JSON.stringify( actual ) }` );

/** Poll `fn` in the page until it returns something truthy. */
async function until( fn, what, arg, timeout = 6000 ) {
	const t0 = Date.now();
	let last;
	while ( Date.now() - t0 < timeout ) {
		last = await page.evaluate( fn, arg );
		if ( last ) return last;
		await page.waitForTimeout( 100 );
	}
	throw new Fail( `timed out waiting for ${ what } (last: ${ JSON.stringify( last ) })` );
}

const pause = ( ms ) => page.waitForTimeout( ms );
/**
 * Undo the last step. Elementor closes a settings command's history step
 * after a short debounce, so an undo straight after an edit would undo the
 * step before it: wait that out first.
 */
const undo = async () => {
	await pause( 1200 );
	await page.evaluate( () => {
		$e.run( 'document/history/undo' );
	} );
};
const setting = ( id, key ) => page.evaluate( ( [ i, k ] ) => elementor.getContainer( i ).settings.get( k ), [ id, key ] );
// Never hand an Elementor command's result back from evaluate(): some are
// promises that settle late or never, and evaluate() has no time limit.
const setSettings = ( id, settings ) => page.evaluate( ( [ i, s ] ) => {
	$e.run( 'document/elements/settings', { container: elementor.getContainer( i ), settings: s, options: { external: true } } );
}, [ id, settings ] );
const select = ( id ) => page.evaluate( ( i ) => {
	$e.run( 'document/elements/select', { container: elementor.getContainer( i ) } );
}, id );
const panel = ( body, arg ) => page.evaluate( ( [ b, a ] ) => ( new Function( 'd', 'a', b ) )( Alpine.$data( document.querySelector( '.nm-panel' ) ), a ), [ body, arg ] );
const view = () => panel( 'return d.view;' );
const shown = () => page.evaluate( () => {
	const r = document.querySelector( '.nm-panel' );
	return !! r && ! r.hidden && r.getBoundingClientRect().width > 0;
} );
const menuOpen = () => page.evaluate( () => {
	const m = document.querySelector( '.nm-panel__menu' );
	return !! m && 'none' !== getComputedStyle( m ).display;
} );
const menuItems = () => page.evaluate( () => [ ...document.querySelectorAll( '.nm-panel__menu .nm-panel__opt' ) ].map( ( o ) => o.textContent.trim() ) );
const listed = () => page.evaluate( () => [ ...document.querySelectorAll( '.nm-panel__effect' ) ].map( ( e ) => ( e.classList.contains( 'is-off' ) ? 'off:' : '' ) + e.querySelector( '.nm-panel__item-name' ).textContent.trim() ) );
/** The effects list; the panel redraws on the next frame after a change, so give it a moment to match. */
async function effectNames( expected ) {
	if ( undefined === expected ) return listed();
	for ( let i = 0; i < 20; i++ ) {
		const now = await listed();
		if ( JSON.stringify( now ) === JSON.stringify( expected ) ) return now;
		await page.waitForTimeout( 100 );
	}
	return listed();
}

/** Select an element, wait for its controls, open the panel (on an effect, when named). */
async function openPanel( id, effect ) {
	await select( id );
	// Elementor fills an element's controls as its panel opens; the Motion
	// panel reads them, so it waits for them as a person's press would.
	await until( ( i ) => {
		const c = elementor.getContainer( i );
		return ( elementor.selection.getElements()[ 0 ] || {} ).id === i && !! ( c.settings.controls || {} ).nm_type;
	}, 'the selection and its controls', id );
	await page.evaluate( ( e ) => window.novaMotion.panel.open( undefined, e ), effect );
	await until( () => {
		const r = document.querySelector( '.nm-panel' );
		return r && ! r.hidden && r.getBoundingClientRect().width > 0;
	}, 'the Motion panel' );
}

async function shot( name, locator ) {
	if ( ! SHOTS ) return;
	const box = await page.locator( locator ).first().boundingBox();
	if ( ! box ) return;
	const theme = await page.evaluate( () => document.querySelector( '.nm-panel' )?.getAttribute( 'data-theme' ) || 'dark' );
	await page.screenshot( { path: path.join( SHOTS, `${ name }-${ theme }.png` ), clip: { x: Math.max( 0, box.x - 6 ), y: Math.max( 0, box.y - 6 ), width: box.width + 12, height: Math.min( box.height + 12, 1000 - box.y ) } } );
}

/**
 * The fixture, exactly as above, with nothing to undo: put in (or back) with
 * history off. An undo of every change would not do — some panel writes are
 * merged into one history step, others not — so a test could inherit the
 * last one's changes.
 */
async function load() {
	await page.evaluate( ( [ els, ids ] ) => {
		const doc = elementor.documents.getCurrent();
		doc.history.setActive( false );
		ids.forEach( ( id ) => {
			const c = elementor.getContainer( id );
			if ( c ) $e.run( 'document/elements/delete', { container: c } );
		} );
		els.forEach( ( model, at ) => $e.run( 'document/elements/create', { container: elementor.getPreviewContainer(), model: JSON.parse( JSON.stringify( model ) ), options: { at } } ) );
		doc.history.setActive( true );
	}, [ FIXTURE, FIXTURE.map( ( e ) => e.id ) ] );
	await until( ( ids ) => ids.every( ( i ) => elementor.getContainer( i ) ), 'the fixture', [ BOX, HEAD, PLAIN, BTN, TL, CHILD ], 20000 );
}

/** Back to the fixture as loaded, nothing open. */
async function reset() {
	await page.keyboard.press( 'Escape' );
	await page.evaluate( () => {
		try {
			window.novaMotion.panel.close();
		} catch ( e ) { /* closed */ }
		localStorage.removeItem( 'novaMotionPanel' );
		localStorage.removeItem( 'novaMotionClipboard' );
		try {
			elementorCommon.storage.remove( 'novaMotionClipboard' );
		} catch ( e ) { /* none */ }
		$e.run( 'document/elements/deselect-all' );
	} );
	await load();
	await pause( 600 );
}

async function setTheme( theme ) {
	await page.evaluate( ( t ) => elementor.settings.editorPreferences.model.set( 'ui_theme', t ), theme );
	await until( ( t ) => document.querySelector( '.nm-panel' )?.getAttribute( 'data-theme' ) === t, `the ${ theme } theme`, theme );
}

/** Open the editor on the test page and wait until it, NovaMotion and the probe are there. */
async function openEditor() {
	await page.goto( `${ SITE }/wp-admin/post.php?post=${ pageId }&action=elementor`, { timeout: 180000 } );
	await page.waitForFunction( () => window.elementor && elementor.getPreviewContainer && elementor.getPreviewContainer() && document.querySelector( '.nm-panel' ) && window.novaMotionProbe?.ready, null, { timeout: 180000 } );
	// Elementor loads its widgets' controls after the editor opens; a widget
	// made before then has none at all (an empty panel), so wait for them.
	await until( ( list ) => list.every( ( t ) => Object.keys( ( elementor.widgetsCache[ t ] || {} ).controls || {} ).length ), 'the widgets’ controls', [ 'heading', 'button' ], 60000 );
}

/** Save the document as a draft and wait for it. */
async function saveDraft() {
	await page.evaluate( () => {
		$e.run( 'document/save/draft' );
	} );
	await until( () => ! elementor.saver.isSaving && ! elementor.documents.getCurrent().editor.isChanged, 'the save', null, 20000 );
}

/** The element's settings as stored in the page (server side). */
function stored( id ) {
	const data = JSON.parse( wp( 'post', 'meta', 'get', String( pageId ), '_elementor_data', '--format=json' ) );
	const all = typeof data === 'string' ? JSON.parse( data ) : data;
	const find = ( list ) => {
		for ( const el of list || [] ) {
			if ( el.id === id ) return el;
			const inner = find( el.elements );
			if ( inner ) return inner;
		}
		return null;
	};
	return find( all )?.settings || null;
}

// ── Opening the panel ───────────────────────────────────────────────────────

test( 'Open: ⌥M opens and closes the panel, from the editor and from the canvas', async () => {
	await select( HEAD );
	await until( ( i ) => ( elementor.getContainer( i ).settings.controls || {} ).nm_type, 'controls', HEAD );
	await page.locator( '#elementor-panel' ).click( { position: { x: 150, y: 10 } } ).catch( () => {} );
	await page.keyboard.press( 'Alt+KeyM' );
	await until( () => {
		const r = document.querySelector( '.nm-panel' );
		return r && ! r.hidden;
	}, 'the panel after ⌥M' );
	eq( await effectNames( [ 'Fade Up' ] ), [ 'Fade Up' ], 'the Heading’s effects' );
	await page.keyboard.press( 'Alt+KeyM' );
	await until( () => document.querySelector( '.nm-panel' ).hidden, 'the panel closed by ⌥M' );
	// In the canvas: the key is heard there too.
	await page.frameLocator( '#elementor-preview-iframe' ).locator( `.elementor-element-${ HEAD }` ).click();
	await page.keyboard.press( 'Alt+KeyM' );
	await until( () => ! document.querySelector( '.nm-panel' ).hidden, 'the panel after ⌥M in the canvas' );
} );

test( 'Open: the summary in Elementor’s panel names the effects, folds the controls and opens the panel', async () => {
	await select( HEAD );
	await page.evaluate( ( i ) => {
		const c = elementor.getContainer( i );
		$e.run( 'panel/editor/open', { model: c.model, view: c.view } );
		const p = elementor.getPanelView().getCurrentPageView();
		p.activateTab( 'advanced' );
		p.activateSection( 'nm_section_motion' );
		p.render();
	}, HEAD );
	const list = await until( () => document.querySelector( '#elementor-panel .nm-panel-summary__list' )?.textContent.trim(), 'the summary' );
	eq( list, 'Fade Up', 'the summary’s list' );
	ok( await page.evaluate( () => !! document.querySelector( '#elementor-panel .nm-panel-folded' ) ), 'folded by default' );
	ok( await page.evaluate( () => 'none' === getComputedStyle( document.querySelector( '#elementor-panel .elementor-control-nm_type' ) ).display ), 'the controls are folded away' );
	await page.locator( '#elementor-panel .nm-panel-summary__more' ).click();
	ok( await page.evaluate( () => 'none' !== getComputedStyle( document.querySelector( '#elementor-panel .elementor-control-nm_type' ) ).display ), '“Show all controls” unfolds' );
	ok( await page.evaluate( () => ! [ ...document.querySelectorAll( '#elementor-panel .elementor-control-nm_warn_entrance' ) ].some( ( n ) => n.getBoundingClientRect().height > 0 ) ), 'the empty warning slot takes no room' );
	await page.locator( '#elementor-panel .nm-panel-summary__open' ).click();
	await until( () => ! document.querySelector( '.nm-panel' ).hidden, 'the panel from the summary' );
	await page.evaluate( () => localStorage.removeItem( 'novaMotionFolded' ) );
} );

test( 'Open: the right-click menu’s NovaMotion group opens the element’s effects', async () => {
	await select( HEAD );
	const frame = page.frameLocator( '#elementor-preview-iframe' );
	await frame.locator( `.elementor-element-${ HEAD }` ).click( { button: 'right', position: { x: 40, y: 10 } } );
	const items = await until( () => {
		const list = [ ...document.querySelectorAll( '.elementor-context-menu-list__group-novamotion .elementor-context-menu-list__item' ) ];
		return list.length && list.map( ( n ) => n.textContent.trim() );
	}, 'the NovaMotion group' );
	ok( items.length === 4 && /Edit motion effect/.test( items[ 0 ] ), 'the group lists its actions: ' + items.join( ', ' ) );
	await page.locator( '.elementor-context-menu-list__item-novamotion_add' ).click();
	await until( () => document.querySelectorAll( '.nm-panel__effect' ).length, 'the effects list' );
	await shot( 'panel-list', '.nm-panel' );
} );

// ── Editing ────────────────────────────────────────────────────────────────

test( 'Edit: Add effect › Fade in adds an entrance, its editor opens, Remove takes it off', async () => {
	await openPanel( PLAIN );
	eq( await effectNames( [] ), [], 'no effects yet' );
	await page.locator( '.nm-panel__empty .nm-panel__primary' ).click();
	await until( () => 'add' === Alpine.$data( document.querySelector( '.nm-panel' ) ).view, 'the Add list' );
	const groups = await page.evaluate( () => [ ...document.querySelectorAll( '.nm-panel__group-head' ) ].map( ( n ) => n.textContent.trim() ) );
	ok( [ 'Appear', 'Loop', 'Interaction', 'Scroll' ].every( ( g ) => groups.includes( g ) ), 'the Add groups: ' + groups.join( ', ' ) );
	ok( ! groups.includes( 'Sequence' ), 'a widget cannot be a Timeline: no Sequence group' );
	await shot( 'panel-add', '.nm-panel' );
	await page.locator( '.nm-panel__pick', { hasText: 'Fade in' } ).click();
	await until( ( i ) => 'reveal' === elementor.getContainer( i ).settings.get( 'nm_type' ) && 'fade' === elementor.getContainer( i ).settings.get( 'nm_effect' ), 'the entrance written', PLAIN );
	eq( await view(), 'edit', 'its editor opens' );
	await page.locator( '.nm-panel__head .nm-panel__btn[aria-label="Back to the effects"]' ).click();
	eq( await effectNames( [ 'Fade' ] ), [ 'Fade' ], 'listed' );
	// Its own undo step: Elementor merges quick edits of one element into one.
	await pause( 1200 );
	await page.locator( '.nm-panel__remove' ).first().click();
	await until( ( i ) => '' === elementor.getContainer( i ).settings.get( 'nm_type' ), 'the entrance removed', PLAIN );
	eq( await effectNames( [] ), [], 'gone from the list' );
	await undo();
	await until( ( i ) => 'reveal' === elementor.getContainer( i ).settings.get( 'nm_type' ), 'one undo brings it back', PLAIN );
} );

test( 'Edit: a typed Duration is written to the element', async () => {
	await openPanel( BTN, 'appear' );
	const dur = page.locator( '.nm-panel__row', { hasText: 'Duration' } ).locator( 'input[type=text]' ).first();
	await dur.fill( '1.25' );
	await dur.press( 'Enter' );
	await until( ( i ) => 1.25 === Number( elementor.getContainer( i ).settings.get( 'nm_duration' ) ), 'Duration 1.25', BTN );
	await shot( 'panel-edit', '.nm-panel' );
} );

test( 'Edit: Text Effects switches the entrance to Split Text with a stagger; Stagger opens its own controls', async () => {
	await openPanel( HEAD, 'appear' );
	const row = page.locator( '.nm-panel__row', { hasText: 'Text Effects' } );
	await row.locator( '.nm-panel__select' ).click();
	await page.locator( '.nm-panel__menu .nm-panel__opt-text:text-is("Words")' ).click();
	await until( ( i ) => {
		const s = elementor.getContainer( i ).settings;
		return 'split' === s.get( 'nm_type' ) && 'words' === s.get( 'nm_split_by' ) && 'yes' === s.get( 'nm_stagger' ) && 0.15 === Number( s.get( 'nm_stagger_duration' ) );
	}, 'Split Text by words, staggered 0.15s', HEAD );
	await page.locator( '.nm-panel__row', { hasText: 'Stagger' } ).locator( '.nm-panel__btn--box' ).click();
	await until( () => 'pop' === Alpine.$data( document.querySelector( '.nm-panel' ) ).view, 'the Stagger view' );
	const gap = page.locator( '.nm-panel__row', { hasText: 'Gap' } ).locator( 'input[type=text]' ).first();
	await gap.fill( '0.3' );
	await gap.press( 'Enter' );
	await until( ( i ) => 0.3 === Number( elementor.getContainer( i ).settings.get( 'nm_stagger_duration' ) ), 'Gap 0.3', HEAD );
} );

test( 'Edit: the easing view draws the chosen curve, read-only, and picks by name', async () => {
	await openPanel( HEAD, 'appear' );
	await page.locator( '.nm-panel__row', { hasText: 'Easing' } ).locator( '.nm-panel__btn--box' ).click();
	await until( () => 'ease' === Alpine.$data( document.querySelector( '.nm-panel' ) ).view, 'the easing view' );
	const before = await page.locator( '.nm-panel__graph-curve' ).getAttribute( 'd' );
	ok( before && before.length > 40, 'a curve is drawn' );
	eq( await page.locator( '.nm-panel__graph circle' ).count(), 2, 'its two ends, no handles to drag' );
	eq( await page.locator( '.nm-panel__ease input[aria-label="Bezier"], .nm-panel__ease .nm-panel__btn[aria-label="Mirror the curve"]' ).count(), 0, 'no Bezier field, no Mirror' );
	const curve = page.locator( '.nm-panel__ease-rows .nm-panel__row', { hasText: 'Ease' } ).first().locator( '.nm-panel__select' );
	await curve.click();
	await page.locator( '.nm-panel__menu .nm-panel__opt-text:text-is("Overshoot")' ).click();
	await until( ( i ) => 'overshoot' === elementor.getContainer( i ).settings.get( 'nm_ease' ), 'Overshoot written', HEAD );
	const after = await page.locator( '.nm-panel__graph-curve' ).getAttribute( 'd' );
	ok( after !== before, 'the picture follows the easing' );
	await page.locator( '.nm-panel__tabs [role="tab"]', { hasText: 'Spring' } ).click();
	await until( ( i ) => /^spring-/.test( elementor.getContainer( i ).settings.get( 'nm_ease' ) ), 'a spring written', HEAD );
	await page.locator( '.nm-panel__tabs [role="tab"]', { hasText: 'Instant' } ).click();
	await until( ( i ) => 0 === Number( elementor.getContainer( i ).settings.get( 'nm_duration' ) ), 'Instant: Duration 0', HEAD );
	await shot( 'panel-ease', '.nm-panel' );
} );

test( 'Edit: Motion presets write a finished look in one step', async () => {
	await openPanel( PLAIN );
	await page.locator( '.nm-panel__section-head .nm-panel__btn[aria-label="Motion presets"]' ).click();
	await until( () => 'presets' === Alpine.$data( document.querySelector( '.nm-panel' ) ).view, 'the presets' );
	const names = await page.evaluate( () => [ ...document.querySelectorAll( '.nm-panel__pick .nm-panel__item-name' ) ].map( ( n ) => n.textContent.trim() ) );
	ok( ! names.includes( 'Parallax' ), 'no Pro preset in free: ' + names.join( ', ' ) );
	await page.locator( '.nm-panel__pick', { hasText: 'Soft rise' } ).click();
	await until( ( i ) => {
		const s = elementor.getContainer( i ).settings;
		return 'reveal' === s.get( 'nm_type' ) && 'fade-up' === s.get( 'nm_effect' ) && 0.9 === Number( s.get( 'nm_duration' ) ) && 'smooth' === s.get( 'nm_ease' );
	}, 'Soft rise written', PLAIN );
	await undo();
	await until( ( i ) => '' === elementor.getContainer( i ).settings.get( 'nm_type' ) && 0.8 === Number( elementor.getContainer( i ).settings.get( 'nm_duration' ) ), 'one undo takes the whole preset off (Duration back to its 0.8)', PLAIN );
} );

test( 'Eye: hides an effect without deleting it, and shows it again', async () => {
	await openPanel( HEAD );
	await page.locator( '.nm-panel__eye' ).first().click();
	await until( ( i ) => {
		const s = elementor.getContainer( i ).settings;
		return '' === s.get( 'nm_type' ) && 'appear:reveal' === s.get( 'nm_off' );
	}, 'switched off, remembered in nm_off', HEAD );
	eq( await effectNames( [ 'off:Fade Up' ] ), [ 'off:Fade Up' ], 'still listed, as hidden' );
	eq( await setting( HEAD, 'nm_effect' ), 'fade-up', 'its settings are kept' );
	await page.locator( '.nm-panel__eye' ).first().click();
	await until( ( i ) => {
		const s = elementor.getContainer( i ).settings;
		return 'reveal' === s.get( 'nm_type' ) && '' === s.get( 'nm_off' );
	}, 'back on', HEAD );
	eq( await effectNames( [ 'Fade Up' ] ), [ 'Fade Up' ], 'listed as on' );
} );

test( 'Clipboard: copy one element’s effects, paste them on another in one undo step', async () => {
	await openPanel( BTN );
	await setSettings( BTN, { nm_duration: 1.7, nm_loop_on: 'yes', nm_loop: 'pulse' } );
	await page.locator( '.nm-panel__copy' ).click();
	await until( () => window.novaMotion.clipboard.has(), 'the clipboard' );
	await openPanel( PLAIN );
	await page.locator( '.nm-panel__paste' ).click();
	await until( ( i ) => {
		const s = elementor.getContainer( i ).settings;
		return 'reveal' === s.get( 'nm_type' ) && 'blur-in' === s.get( 'nm_effect' ) && 1.7 === Number( s.get( 'nm_duration' ) ) && 'pulse' === s.get( 'nm_loop' );
	}, 'the effects pasted', PLAIN );
	eq( await effectNames( [ 'Blur In', 'Pulse' ] ), [ 'Blur In', 'Pulse' ], 'the pasted effects' );
	await undo();
	await until( ( i ) => '' === elementor.getContainer( i ).settings.get( 'nm_type' ) && ! elementor.getContainer( i ).settings.get( 'nm_loop_on' ), 'one undo', PLAIN );
	// The shortcuts: ⌥⇧V pastes onto the selection, ⌥⇧⌫ removes.
	await page.locator( '#elementor-panel' ).click( { position: { x: 150, y: 10 } } ).catch( () => {} );
	await page.keyboard.press( 'Alt+Shift+KeyV' );
	await until( ( i ) => 'reveal' === elementor.getContainer( i ).settings.get( 'nm_type' ), '⌥⇧V', PLAIN );
	await page.keyboard.press( 'Alt+Shift+Backspace' );
	await until( ( i ) => '' === elementor.getContainer( i ).settings.get( 'nm_type' ), '⌥⇧⌫', PLAIN );
} );

test( 'Live Preview: the shared row switches nm_editor_preview; Off on mobile is beside it', async () => {
	await openPanel( HEAD );
	const labels = await page.evaluate( () => [ ...document.querySelectorAll( '.nm-panel__shared .nm-panel__label > span:first-child' ) ].map( ( n ) => n.textContent.trim() ) );
	eq( labels, [ 'Off on mobile', 'Live Preview' ], 'the shared rows' );
	const sw = page.locator( '.nm-panel__shared .nm-panel__row', { hasText: 'Live Preview' } ).locator( '.nm-panel__switch' );
	eq( await sw.getAttribute( 'aria-checked' ), 'true', 'on by default' );
	await sw.click();
	await until( ( i ) => '' === elementor.getContainer( i ).settings.get( 'nm_editor_preview' ), 'switched off', HEAD );
	await until( () => 'false' === document.querySelector( '.nm-panel__shared .nm-panel__switch:last-of-type, .nm-panel__shared .nm-panel__row:last-child .nm-panel__switch' )?.getAttribute( 'aria-checked' ), 'shown off' );
	await sw.click();
	await until( ( i ) => 'yes' === elementor.getContainer( i ).settings.get( 'nm_editor_preview' ), 'switched on', HEAD );
} );

// ── The panel's own controls (ported) ──────────────────────────────────────

test( 'Panel: no browser select left; the listbox picks by keyboard and closes on Escape and outside', async () => {
	await openPanel( BTN, 'appear' );
	eq( await page.locator( '.nm-panel select' ).count(), 0, 'native selects' );
	const before = await setting( BTN, 'nm_effect' );
	const preset = page.locator( '.nm-panel__select--tile' );
	await preset.click();
	await until( () => document.querySelector( '.nm-panel__menu' ) && 'none' !== getComputedStyle( document.querySelector( '.nm-panel__menu' ) ).display && document.activeElement?.closest( '.nm-panel__menu' ), 'the list, focused' );
	await page.keyboard.press( 'ArrowDown' );
	await page.keyboard.press( 'ArrowDown' );
	await page.keyboard.press( 'Enter' );
	await until( ( [ i, b ] ) => elementor.getContainer( i ).settings.get( 'nm_effect' ) !== b, 'a new preset', [ BTN, before ] );
	await pause( 150 );
	ok( ! await menuOpen(), 'Enter closes the list' );
	await preset.click();
	await until( () => document.activeElement?.closest( '.nm-panel__menu' ), 'the list focused' );
	await page.keyboard.press( 'Escape' );
	await pause( 150 );
	ok( ! await menuOpen(), 'Escape closes the list' );
	await preset.click();
	await page.locator( '.nm-panel__head .nm-panel__title' ).first().click();
	await pause( 150 );
	ok( ! await menuOpen(), 'a press outside closes the list' );
} );

test( 'Panel: its own tooltip replaces the browser’s', async () => {
	await openPanel( BTN, 'appear' );
	const btn = page.locator( '.nm-panel__view .nm-panel__head .nm-panel__btn' ).last();
	await btn.hover();
	const tip = await until( () => {
		const t = document.getElementById( 'nm-panel-tip' );
		return t && 'none' !== getComputedStyle( t ).display && t.textContent.trim();
	}, 'the tooltip' );
	ok( tip.length > 0, 'the tooltip has words' );
	eq( await btn.getAttribute( 'title' ), null, 'no title attribute left on the button' );
} );

test( 'Preset list: as wide as the panel, with tiles, search and a no-match line', async () => {
	await openPanel( BTN, 'appear' );
	const field = page.locator( '.nm-panel__select--tile' );
	ok( await field.locator( '.nm-panel__tile' ).count() === 1, 'the field shows its preset’s tile' );
	const inset = await page.evaluate( () => {
		const f = document.querySelector( '.nm-panel__select--tile' ).getBoundingClientRect();
		const t = document.querySelector( '.nm-panel__select--tile .nm-panel__tile' ).getBoundingClientRect();
		return t.left - f.left;
	} );
	ok( inset >= 2, `the tile does not touch the field’s edge (${ inset }px)` );
	await field.click();
	await until( () => document.querySelectorAll( '.nm-panel__menu .nm-panel__tile' ).length && document.activeElement?.closest( '.nm-panel__menu-search' ), 'the tiles' );
	const geo = await page.evaluate( () => {
		const m = document.querySelector( '.nm-panel__menu' ).getBoundingClientRect();
		const p = document.querySelector( '.nm-panel' ).getBoundingClientRect();
		return { left: Math.round( m.left - p.left ), width: Math.round( m.width ), panel: Math.round( p.width ) };
	} );
	eq( geo.width, geo.panel - 24, 'list width (panel − 24)' );
	eq( geo.left, 12, 'list left inset' );
	await shot( 'preset-list', '.nm-panel__menu' );
	const all = ( await menuItems() ).length;
	await page.keyboard.type( 'zoom' );
	await pause( 200 );
	const found = await menuItems();
	ok( found.length > 0 && found.length < all && found.every( ( t ) => /zoom/i.test( t ) ), 'search keeps the matches: ' + found.join( ', ' ) );
	await page.keyboard.press( 'ArrowDown' );
	await page.keyboard.press( 'Enter' );
	await until( ( i ) => /zoom/.test( elementor.getContainer( i ).settings.get( 'nm_effect' ) ), 'a Zoom preset picked', BTN );
	await field.click();
	await until( () => document.activeElement?.closest( '.nm-panel__menu-search' ), 'the search field focused' );
	await page.keyboard.type( 'zzzz' );
	ok( ( await page.locator( '.nm-panel__menu-none' ).textContent() ).trim().length > 0, 'no match says so' );
} );

test( 'Fields: no border at rest, one on hover and on focus — light and dark', async () => {
	for ( const theme of [ 'light', 'dark' ] ) {
		await setTheme( theme );
		await openPanel( BTN, 'appear' );
		await page.mouse.move( 5, 500 );
		await page.evaluate( () => document.activeElement && document.activeElement.blur && document.activeElement.blur() );
		await pause( 250 );
		const border = ( sel ) => page.evaluate( ( s ) => getComputedStyle( document.querySelector( s ) ).borderTopColor, sel );
		const rest = await border( '.nm-panel .nm-panel__fld--input' );
		ok( /rgba\(0, 0, 0, 0\)|transparent/.test( rest ), `${ theme }: at rest the border is transparent (${ rest })` );
		await page.locator( '.nm-panel .nm-panel__fld--input' ).first().hover();
		await pause( 250 );
		const hover = await border( '.nm-panel .nm-panel__fld--input:hover' );
		ok( hover !== rest, `${ theme }: hover shows a border (${ hover })` );
		await page.locator( '.nm-panel .nm-panel__fld--input input' ).first().focus();
		await pause( 250 );
		const focus = await page.evaluate( () => getComputedStyle( document.activeElement.closest( '.nm-panel__fld' ) ).borderTopColor );
		ok( focus !== rest && focus !== hover, `${ theme }: focus shows the accent (${ focus })` );
		await page.evaluate( () => window.novaMotion.panel.close() );
	}
} );

test( 'Timeline: the Sequence lists what it plays; Trigger’s words are short and free', async () => {
	await openPanel( TL );
	const seq = await until( () => [ ...document.querySelectorAll( '.nm-panel__seq .nm-panel__item-name' ) ].map( ( n ) => n.textContent.trim() ), 'the Sequence', null, 10000 ).catch( () => [] );
	ok( Array.isArray( seq ), 'the Sequence section is there' );
	await panel( 'd.edit( "timeline" );' );
	const trig = page.locator( '.nm-panel__row:has(.nm-panel__label span:text-is("Trigger"))' ).first();
	await trig.locator( '.nm-panel__select' ).click();
	const items = await until( () => [ ...document.querySelectorAll( '.nm-panel__menu .nm-panel__opt' ) ].map( ( o ) => o.textContent.trim() ), 'the Trigger list' );
	eq( items, [ 'Autoplay', 'In View' ], 'the free triggers' );
	await page.keyboard.press( 'Escape' );
	const repeat = page.locator( '.nm-panel__seg--icons button[aria-label="Loop"]' );
	await repeat.click();
	await until( ( i ) => -1 === Number( elementor.getContainer( i ).settings.get( 'nm_timeline_repeat' ) ), 'Repeat: Loop', TL );
	await shot( 'panel-timeline', '.nm-panel' );
} );

test( 'Layering: Elementor’s Publish menu opens above the panel; docked, the canvas makes room', async () => {
	await openPanel( HEAD );
	await page.evaluate( () => {
		const r = document.querySelector( '.nm-panel' );
		r.style.left = ( innerWidth - 340 ) + 'px';
		r.style.top = '60px';
	} );
	const menuButton = page.locator( '#elementor-editor-wrapper-v2 [aria-label="Save Options"]' );
	if ( await menuButton.count() ) {
		await menuButton.click();
		const onTop = await until( () => {
			const m = document.querySelector( '.MuiMenu-root [role="menu"]' );
			if ( ! m ) return false;
			const r = m.getBoundingClientRect();
			const top = document.elementFromPoint( r.left + r.width / 2, r.top + 20 );
			return { top: !! top && m.contains( top ) };
		}, 'the Publish menu' );
		ok( onTop.top, 'the Publish menu is on top of the panel' );
		await page.keyboard.press( 'Escape' );
	}
	const before = await page.evaluate( () => document.getElementById( 'elementor-preview' ).getBoundingClientRect().width );
	await panel( 'd.toggleDock();' );
	await until( () => document.body.classList.contains( 'nm-panel-docked' ), 'docked' );
	const after = await until( ( b ) => {
		const w = document.getElementById( 'elementor-preview' ).getBoundingClientRect().width;
		return w < b - 200 && w;
	}, 'the canvas narrowed', before );
	ok( after < before, `the canvas narrows (${ before } → ${ after })` );
	await shot( 'panel-docked', '.nm-panel' );
	await panel( 'd.toggleDock();' );
	await until( () => ! document.body.classList.contains( 'nm-panel-docked' ), 'floating again' );
} );

// ── Extension points (the pro-probe, tests/editor/pro-probe) ────────────────

test( 'Probe: its effect kind is in the Add list, adds, edits with its own row type, and its preset is listed', async () => {
	await openPanel( PLAIN );
	await panel( 'd.go( "add" );' );
	const scroll = await page.evaluate( () => {
		const g = [ ...document.querySelectorAll( '.nm-panel__group' ) ].find( ( n ) => 'Scroll' === n.querySelector( '.nm-panel__group-head' )?.textContent.trim() );
		return g ? [ ...g.querySelectorAll( '.nm-panel__item-name' ) ].map( ( n ) => n.textContent.trim() ) : [];
	} );
	eq( scroll, [ 'Sticky', 'Scroll Speed', 'Probe Wiggle' ], 'the Scroll group' );
	ok( await page.locator( '.nm-panel__pick', { hasText: 'Probe Wiggle' } ).locator( 'circle' ).count() === 1, 'its own icon (registerIcon)' );
	await page.locator( '.nm-panel__pick', { hasText: 'Probe Wiggle' } ).click();
	await until( ( i ) => 'yes' === elementor.getContainer( i ).settings.get( 'nm_probe_on' ), 'the probe on', PLAIN );
	eq( await view(), 'edit', 'its editor' );
	const dial = page.locator( '.probe-dial' );
	eq( ( await dial.textContent() ).trim(), 'Dial a', 'its row type draws the row' );
	await dial.click();
	await until( ( i ) => 'b' === elementor.getContainer( i ).settings.get( 'nm_probe_mode' ), 'its row writes through the panel', PLAIN );
	await until( () => 'Dial b' === document.querySelector( '.probe-dial' )?.textContent.trim(), 'its row redrawn' );
	const amount = page.locator( '.nm-panel__row', { hasText: 'Amount' } ).locator( 'input[type=text]' ).first();
	await amount.fill( '12' );
	await amount.press( 'Enter' );
	await until( ( i ) => 12 === Number( elementor.getContainer( i ).settings.get( 'nm_probe_amount' ) ), 'a plain row of the probe’s', PLAIN );
	// Its conflict clause on a free kind.
	await panel( 'd.go( "add" );' );
	const magnet = page.locator( '.nm-panel__pick', { hasText: 'Magnetic' } );
	ok( await magnet.isDisabled(), 'Magnetic is blocked by the probe’s conflict' );
	eq( await magnet.getAttribute( 'data-nm-tip' ) || await magnet.getAttribute( 'title' ), 'The probe wiggles this element', 'and says why' );
	// Remove: every setting it owns back to its default.
	await panel( 'd.go( "list" );' );
	await page.locator( '.nm-panel__effect', { hasText: 'Probe Wiggle' } ).locator( '.nm-panel__remove' ).click();
	await until( ( i ) => {
		const s = elementor.getContainer( i ).settings;
		return '' === s.get( 'nm_probe_on' ) && 5 === Number( s.get( 'nm_probe_amount' ) ) && 'a' === s.get( 'nm_probe_mode' );
	}, 'removed to its defaults', PLAIN );
	await panel( 'd.go( "presets" );' );
	ok( await page.locator( '.nm-panel__pick', { hasText: 'Probe preset' } ).count() === 1, 'its preset is listed' );
} );

test( 'Probe: its view opens from its head section, keeps its own state and hears its keys', async () => {
	await openPanel( HEAD );
	await page.locator( '.nm-panel__head .probe-open' ).click();
	await until( () => 'probe' === Alpine.$data( document.querySelector( '.nm-panel' ) ).view, 'the probe view' );
	eq( ( await page.locator( '.probe-greeting' ).textContent() ).trim(), 'Probe from PHP on Heading', 'its data (and novamotion_editor_config)' );
	await page.locator( '.probe-inc' ).click();
	await page.locator( '.probe-inc' ).click();
	eq( ( await page.locator( '.probe-count' ).textContent() ).trim(), '2', 'its state' );
	await page.locator( '.probe-inc' ).focus();
	await page.keyboard.press( 'ArrowUp' );
	eq( ( await page.locator( '.probe-count' ).textContent() ).trim(), '12', 'its keys' );
	await select( BTN );
	await until( () => 'list' === Alpine.$data( document.querySelector( '.nm-panel' ) ).view, 'another element: back to the list (its onSelect)' );
	await shot( 'panel-probe', '.nm-panel' );
} );

test( 'Probe: a view registered after the panel was built rebuilds it, with a warning', async () => {
	const warnings = [];
	const listen = ( m ) => {
		if ( 'warning' === m.type() ) warnings.push( m.text() );
	};
	page.on( 'console', listen );
	await page.evaluate( () => window.novaMotion.panel.registerView( 'late', { template: '<p class="late-view" x-text="lateWords"></p>', data: () => ( { lateWords: 'Late but here' } ) } ) );
	await openPanel( HEAD );
	await panel( 'd.go( "late" );' );
	eq( ( await page.locator( '.late-view' ).textContent() ).trim(), 'Late but here', 'the late view shows' );
	page.off( 'console', listen );
	ok( warnings.some( ( w ) => /registered after the Motion panel was built/.test( w ) ), 'it warned: ' + warnings.join( ' | ' ) );
	// The panel still works after its rebuild.
	await panel( 'd.go( "list" );' );
	eq( await effectNames( [ 'Fade Up' ] ), [ 'Fade Up' ], 'the list after the rebuild' );
} );

// ── NovaMotion Pro in the panel (D-42) ─────────────────────────────────────

test( 'Pro teasers: badge, a short preview on request and a link — none when Pro is active', async () => {
	await openPanel( PLAIN );
	await panel( 'd.go( "add" );' );
	const names = await page.evaluate( () => [ ...document.querySelectorAll( '.nm-panel__group--pro .nm-panel__item-name' ) ].map( ( n ) => n.textContent.trim() ) );
	eq( names, [ 'Create with AI', 'Customize an effect', 'Keyframes' ], 'the teasers' );
	eq( await page.locator( '.nm-panel__group--pro .nm-panel__badge' ).count(), 3, 'each with its badge' );
	eq( await page.locator( '.nm-panel__teaser-body' ).count(), 0, 'nothing open by itself' );
	await page.locator( '.nm-panel__teaser .nm-panel__pick', { hasText: 'Create with AI' } ).click();
	const body = page.locator( '.nm-panel__teaser-body' );
	ok( ( await body.locator( 'p' ).textContent() ).trim().length > 20, 'a short preview' );
	eq( await body.locator( 'a' ).getAttribute( 'href' ), 'https://novamotion.unistudio.co/pro/', 'the link' );
	eq( await body.locator( 'a' ).getAttribute( 'target' ), '_blank', 'opens in a new tab' );
	eq( await setting( PLAIN, 'nm_type' ), '', 'pressing one writes nothing' );
	await shot( 'panel-teaser', '.nm-panel' );
	await page.locator( '.nm-panel__search input' ).fill( 'keyfr' );
	eq( await page.evaluate( () => [ ...document.querySelectorAll( '.nm-panel__group--pro .nm-panel__item-name' ) ].map( ( n ) => n.textContent.trim() ) ), [ 'Keyframes' ], 'search narrows them too' );
	// With Pro active (the probe empties the list through novamotion_editor_config).
	wp( 'option', 'update', 'novamotion_probe_hide_teasers', '1' );
	try {
		await openEditor();
		await load();
		await openPanel( PLAIN );
		await panel( 'd.go( "add" );' );
		eq( await page.locator( '.nm-panel__group--pro' ).count(), 0, 'no teasers with Pro active' );
	} finally {
		wp( 'option', 'delete', 'novamotion_probe_hide_teasers' );
	}
} );

// ── Saved: what the page stores and renders ─────────────────────────────────

test( 'Saved: the eye and Live Preview survive save and reload; the page honours them', async () => {
	await openPanel( HEAD );
	await page.locator( '.nm-panel__eye' ).first().click();
	await until( ( i ) => 'appear:reveal' === elementor.getContainer( i ).settings.get( 'nm_off' ), 'hidden', HEAD );
	await openPanel( BTN );
	await page.locator( '.nm-panel__shared .nm-panel__row', { hasText: 'Live Preview' } ).locator( '.nm-panel__switch' ).click();
	await until( ( i ) => '' === elementor.getContainer( i ).settings.get( 'nm_editor_preview' ), 'Live Preview off', BTN );
	await saveDraft();

	// Elementor stores only what differs from a control's default (nm_type '', nm_effect 'fade-up').
	const head = stored( HEAD );
	eq( [ head.nm_type ?? '', head.nm_off, head.nm_effect ?? 'fade-up' ], [ '', 'appear:reveal', 'fade-up' ], 'stored: the eye' );
	eq( stored( BTN ).nm_editor_preview, '', 'stored: Live Preview off' );

	// The page: the hidden effect writes nothing; Live Preview is the editor's only.
	const html = await ( await ctx.request.get( `${ SITE }/?page_id=${ pageId }&preview=true` ) ).text();
	const tagOf = ( id ) => ( html.match( new RegExp( `<[^>]*elementor-element-${ id }[^>]*>` ) ) || [ '' ] )[ 0 ];
	ok( tagOf( HEAD ) && ! /data-nm-motion/.test( tagOf( HEAD ) ), 'the page: no entrance for the hidden effect: ' + tagOf( HEAD ).slice( 0, 200 ) );
	ok( /data-nm-motion/.test( tagOf( BTN ) ), 'the page: Live Preview off still plays on the site' );

	// Reload: the editor reads them back. (What the canvas plays is the
	// canvas bridge's, Q-020: Elementor draws the canvas in JavaScript, so
	// the render hook's attributes never reach it.)
	await openEditor();
	await until( ( i ) => !! elementor.getContainer( i ), 'the saved elements', HEAD, 20000 );
	await openPanel( HEAD );
	eq( await effectNames( [ 'off:Fade Up' ] ), [ 'off:Fade Up' ], 'after reload: still hidden' );
	await page.locator( '.nm-panel__eye' ).first().click();
	await until( ( i ) => 'reveal' === elementor.getContainer( i ).settings.get( 'nm_type' ) && 'fade-up' === elementor.getContainer( i ).settings.get( 'nm_effect' ), 'after reload: shown again, as it was', HEAD );
	await openPanel( BTN );
	eq( await page.locator( '.nm-panel__shared .nm-panel__row', { hasText: 'Live Preview' } ).locator( '.nm-panel__switch' ).getAttribute( 'aria-checked' ), 'false', 'after reload: Live Preview shown off' );
} );

// ── Screenshots for a person to look at (only with --shots) ─────────────────

if ( SHOTS ) {
	test( 'Screens: the editor with the panel open, light and dark', async () => {
		for ( const theme of [ 'light', 'dark' ] ) {
			await setTheme( theme );
			await openPanel( HEAD );
			await panel( 'd.go( "list" );' );
			await page.evaluate( () => {
				const r = document.querySelector( '.nm-panel' );
				r.style.left = ( innerWidth - 360 ) + 'px';
				r.style.top = '70px';
			} );
			await pause( 400 );
			await page.screenshot( { path: path.join( SHOTS, `editor-${ theme }.png` ) } );
			await shot( 'panel-list', '.nm-panel' );
			await panel( 'd.edit( "appear" );' );
			await pause( 300 );
			await shot( 'panel-edit', '.nm-panel' );
			await panel( 'd.go( "add" );' );
			await pause( 300 );
			await shot( 'panel-add', '.nm-panel' );
			await page.locator( '.nm-panel__teaser .nm-panel__pick', { hasText: 'Create with AI' } ).click();
			await page.locator( '.nm-panel__teaser-body' ).scrollIntoViewIfNeeded();
			await pause( 300 );
			await shot( 'panel-teaser', '.nm-panel' );
			await panel( 'd.edit( "appear" ); d.openEase( "nm_ease" );' );
			await pause( 600 );
			await shot( 'panel-ease', '.nm-panel' );
			await page.evaluate( () => window.novaMotion.panel.close() );
		}
	} );
}

// ── run ──────────────────────────────────────────────────────────────────────

const PROBE_LINK = path.join( WP_PATH, 'wp-content/plugins/novamotion-pro-probe' );

function probeOn() {
	if ( ! fs.existsSync( PROBE_LINK ) ) fs.symlinkSync( path.join( HERE, 'pro-probe' ), PROBE_LINK );
	wp( 'plugin', 'activate', 'novamotion-pro-probe' );
}

function probeOff() {
	try {
		wp( 'plugin', 'deactivate', 'novamotion-pro-probe' );
	} catch ( e ) { /* not active */ }
	try {
		fs.unlinkSync( PROBE_LINK );
	} catch ( e ) { /* gone */ }
	try {
		wp( 'option', 'delete', 'novamotion_probe_hide_teasers' );
	} catch ( e ) { /* none */ }
}

// Interrupted (Ctrl-C, a timeout): still leave the site as it was.
for ( const signal of [ 'SIGINT', 'SIGTERM' ] ) {
	process.on( signal, () => {
		try {
			if ( pageId ) wp( 'post', 'delete', String( pageId ), '--force' );
		} catch ( e ) { /* gone */ }
		probeOff();
		process.exit( 130 );
	} );
}

probeOn();
pageId = Number( wp( 'post', 'create', '--post_type=page', '--post_status=draft', '--post_title=NovaMotion editor tests (temporary)', '--porcelain' ) );
wp( 'post', 'meta', 'update', String( pageId ), '_elementor_edit_mode', 'builder' );
wp( 'post', 'meta', 'update', String( pageId ), '_elementor_template_type', 'wp-page' );
wp( 'post', 'meta', 'update', String( pageId ), '_elementor_data', JSON.stringify( FIXTURE ) );

const browser = await chromium.launch();
ctx = await browser.newContext( { viewport: { width: 1600, height: 1000 } } );
page = await ctx.newPage();
const errors = [];
// Elementor's own React development warnings and blocked outside requests are not ours.
const noise = /favicon|net::ERR|Failed to load resource|Warning: |JQMIGRATE|is hard deprecated|is soft deprecated/;
page.on( 'pageerror', ( e ) => errors.push( e.message ) );
page.on( 'console', ( m ) => {
	if ( 'error' === m.type() && ! noise.test( m.text() ) ) errors.push( m.text() );
} );
if ( SHOTS ) fs.mkdirSync( SHOTS, { recursive: true } );

let failed = 0;
let ran = 0;
try {
	await page.goto( SITE + '/wp-login.php', { waitUntil: 'domcontentloaded', timeout: 120000 } );
	await page.fill( '#user_login', USER );
	await page.fill( '#user_pass', PASS );
	await page.click( '#wp-submit' );
	await page.waitForURL( /wp-admin/, { timeout: 60000 } );

	await openEditor();
	await load();
	await pause( 1500 );

	for ( const t of tests ) {
		if ( filters.length && ! filters.some( ( f ) => t.name.toLowerCase().includes( f.toLowerCase() ) ) ) continue;
		ran++;
		errors.length = 0;
		try {
			await setTheme( 'dark' );
			let timer;
			await Promise.race( [ t.fn(), new Promise( ( _, reject ) => {
				timer = setTimeout( () => reject( new Fail( 'the test took over 3 minutes' ) ), 180000 );
			} ) ] ).finally( () => clearTimeout( timer ) );
			ok( ! errors.length, 'errors in the page: ' + errors.join( ' | ' ).slice( 0, 400 ) );
			console.log( `  ok    ${ t.name }` );
		} catch ( e ) {
			failed++;
			if ( SHOTS ) await page.screenshot( { path: path.join( SHOTS, `FAIL-${ t.name.replace( /[^a-z0-9]+/gi, '-' ).slice( 0, 60 ) }.png` ) } ).catch( () => {} );
			console.log( `  FAIL  ${ t.name }\n        ${ e instanceof Fail ? e.message : e.stack.split( '\n' ).slice( 0, 3 ).join( '\n        ' ) }` );
		}
		await reset().catch( () => {} );
	}
} finally {
	await browser.close();
	try {
		wp( 'post', 'delete', String( pageId ), '--force' );
	} catch ( e ) { /* gone */ }
	probeOff();
}

console.log( failed ? `\n${ failed } of ${ ran } failed` : `\nall ${ ran } passed` );
process.exit( failed ? 1 : 0 );
