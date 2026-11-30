/**
 * The canvas driver: re-initialises an element's motion whenever Elementor
 * re-renders it in the editor canvas.
 *
 * Elementor re-renders an element's DOM on every control change. Without a
 * teardown first, split text, players and listeners would stack up. So this
 * hooks Elementor's per-element ready action and, for just that element:
 * tears its motion down, writes its attributes from its settings
 * (canvas/bridge.js) and starts its motion again (novaMotion.engine
 * destroyScoped / initScoped). In the canvas this is the only driver: the
 * frontend skips its page-wide start there (frontend.js), so nothing runs
 * twice.
 *
 * `frontend/element_ready/global` fires for EVERY element — once as the
 * canvas mounts and again on any control change of any element (Elementor
 * has no narrower hook). So the work is debounced per element: a slider
 * dragged in the panel costs one rebuild once it settles, not one per step.
 * A change that lands in one step (an undo or redo, the Timeline dock) is
 * re-initialised at once instead (flush()).
 *
 * A Timeline is built on its host from every child at once, so a child's
 * re-render rebuilds its host — once per frame however many children changed.
 *
 * Ported from ns-framework assets/src/js/modules/elementor-frontend.js
 * (@62ac893), the motion parts. The source's header, dividers, sliders and
 * nested canvases are not in it; Scroll Animation's and Scroll
 * Scenes' previews and the keyframe route are NovaMotion Pro's.
 */
import { apply } from './bridge.js';

// Coalesce bursts of element_ready (slider drags, fast typing) into one rebuild.
const REINIT_DEBOUNCE_MS = 150;
const pending = new Map(); // element => timeout id

// Until when an element that re-renders is re-inited at once. Elementor
// re-renders about 230 ms after a settings command (measured on the source),
// so a single edit's own render lands inside this window.
let quickUntil = 0;

const engine = () => window.novaMotion?.engine;

function rebuild( node ) {
	engine()?.destroyScoped( node );
	engine()?.initScoped( node );
}

/** The Timeline host an element plays inside, if any. */
const hostOf = ( el ) => el?.parentElement?.closest( '[data-nm-timeline]' ) || null;

/**
 * Replay a Timeline after one of its children re-rendered: the child's own
 * teardown has just pulled its tween out of the sequence, so the host is
 * rebuilt — once per frame, and not at all when the host re-rendered too
 * (Elementor renders a container's children first, then the container,
 * whose own re-init rebuilds it).
 */
const timelineHosts = new Set();

function queueTimelineReplay( el ) {
	const host = hostOf( el );
	if ( ! host ) return;

	if ( ! timelineHosts.size ) {
		window.requestAnimationFrame( () => {
			timelineHosts.forEach( ( node ) => {
				if ( node.isConnected ) rebuild( node );
			} );
			timelineHosts.clear();
		} );
	}

	timelineHosts.add( host );
}

/** Tear down, write the attributes, start again — for one element. */
export function reinit( el, over ) {
	if ( ! el?.isConnected ) return;
	engine()?.destroyScoped( el );
	apply( el, over );
	engine()?.initScoped( el );

	// A Timeline host rebuilt itself just now; a child of one queues it.
	timelineHosts.delete( el );
	queueTimelineReplay( el );
}

/**
 * Re-init every element waiting out the debounce, now — for a change that
 * lands in one step, which would otherwise sit out the debounce and read
 * as lag.
 */
export function flush() {
	quickUntil = window.performance.now() + 1500;
	Array.from( pending ).forEach( ( [ el, timer ] ) => {
		window.clearTimeout( timer );
		pending.delete( el );
		reinit( el );
	} );
}

/**
 * Show an edit now: the element's attributes from its settings, and its
 * Timeline rebuilt, without waiting for Elementor's re-render (which then
 * re-inits at once, see quickUntil). The Timeline dock calls it after each
 * edit it makes.
 *
 * @param {Element} el
 */
export function rebuildNow( el ) {
	if ( ! el?.isConnected ) return;
	apply( el );
	const host = el.matches( '[data-nm-timeline]' ) ? el : hostOf( el );
	if ( host ) rebuild( host );
}

/**
 * Play an element with settings it does not have (yet): written and started
 * as if they were its own, until the returned function puts it back.
 *
 * @param {Element} el
 * @param {Object}  settings Setting name => value, over the element's own.
 * @return {() => void} Restore the element's own motion.
 */
export function preview( el, settings ) {
	reinit( el, settings && 'object' === typeof settings ? settings : {} );
	return () => reinit( el );
}

function onElementReady( $el ) {
	if ( ! window.elementorFrontend?.isEditMode?.() ) return;

	const el = $el?.[ 0 ];
	if ( ! el ) return;

	const waiting = pending.get( el );
	if ( waiting ) window.clearTimeout( waiting );

	if ( window.performance.now() < quickUntil ) {
		pending.delete( el );
		reinit( el );
		return;
	}

	pending.set( el, window.setTimeout( () => {
		pending.delete( el );
		reinit( el );
	}, REINIT_DEBOUNCE_MS ) );
}

/**
 * An undo or redo lands in one step: rebuild at once. Elementor's command
 * bus belongs to the editor's window (the canvas's own `$e` is undefined).
 */
function hearCommands() {
	let bus;
	try {
		bus = window.top?.$e;
	} catch ( e ) {
		return;
	}
	bus?.commands?.on?.( 'run:after', ( component, command ) => {
		if ( 'document/history/undo' === command || 'document/history/redo' === command ) {
			window.setTimeout( flush, 0 );
		}
	} );
}

let started = false;

function register() {
	const hooks = window.elementorFrontend?.hooks;
	if ( started || ! hooks?.addAction ) return;
	started = true;
	hooks.addAction( 'frontend/element_ready/global', onElementReady );
	hearCommands();
}

/**
 * Start driving the canvas.
 *
 * In the canvas, `elementorFrontend.hooks` exists only once the editor's
 * window has called elementorFrontend.init(), after the canvas's own
 * DOMContentLoaded; init() announces itself with the window event
 * `elementor/frontend/init`, before any element renders.
 */
export function startDriver() {
	if ( window.elementorFrontend?.hooks?.addAction ) {
		register();
		return;
	}
	window.addEventListener( 'elementor/frontend/init', register, { once: true } );
}
