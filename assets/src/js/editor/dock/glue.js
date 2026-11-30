/**
 * The dock's way into Elementor and into the canvas.
 *
 * Reads what the panel's elementor.js reads (the selection, an element's
 * settings), and writes through Elementor's own settings command, so undo,
 * history and saving see every change. The canvas is another window: its
 * `novaMotion.canvas` (canvas.js) rebuilds what the dock changed.
 *
 * Ported from ns-framework assets/dist/js/timeline-dock.js (@62ac893),
 * lines 231-389 (selected, timelineOf, presetOf, effectOf, entranceOf, write,
 * soon, listenTo, reveal) and 2985-3020 (batch, flushHistory).
 */
import { __, sprintf } from '../../lib/i18n.js';
import { get, nameOf, optionLabel, selected, timelineOf } from '../elementor.js';
import { hooks, state, ui } from './state.js';
import { invalid } from './util.js';

export { nameOf, selected, timelineOf };
export const setting = get;

/** The element of a node in the canvas. */
export function containerOf( node ) {
	const id = node?.getAttribute?.( 'data-id' );
	try {
		return id && window.elementor ? window.elementor.getContainer( id ) : null;
	} catch ( e ) {
		return null;
	}
}

/** An element's node in the canvas. */
export function nodeOf( container ) {
	const view = container?.view;
	return view?.el ? view.el : null;
}

/** The canvas's `novaMotion.canvas` (canvas.js), or null while it loads. */
export function canvasApi() {
	const frame = document.getElementById( 'elementor-preview-iframe' );
	try {
		return frame?.contentWindow?.novaMotion?.canvas || null;
	} catch ( e ) {
		return null;
	}
}

/** The preset's own name: Fade Up, Blur In… */
export function presetOf( container ) {
	const key = setting( container, 'nm_effect' ) || 'fade-up';
	const labels = window.novaMotion?.config?.vocab?.labels || {};
	return labels[ key ] || optionLabel( container, 'nm_effect', key ) || '';
}

/**
 * The row's label: always the effect, so rows compare like for like. A Split
 * Text entrance says so first; Reveal is the plain case and doesn't.
 */
export function effectOf( container, row ) {
	const effect = presetOf( container );
	return row.split ? sprintf( __( 'Split · %s', 'novamotion' ), effect ) : effect;
}

/** The bottom bar's fuller account: Split Text by words + lines · mask each line · Fade Up. */
export function entranceOf( container, row ) {
	if ( ! row.split ) return [ __( 'Reveal', 'novamotion' ), presetOf( container ) ].join( ' · ' );
	const by = {
		'words,lines': __( 'words + lines', 'novamotion' ),
		words: __( 'words', 'novamotion' ),
		lines: __( 'lines', 'novamotion' ),
		chars: __( 'characters', 'novamotion' ),
	};
	const masks = {
		lines: __( 'line', 'novamotion' ),
		words: __( 'word', 'novamotion' ),
		chars: __( 'character', 'novamotion' ),
	};
	const split = setting( container, 'nm_split_by' ) || 'words,lines';
	const mask = setting( container, 'nm_split_mask' ) || '';
	const parts = [ sprintf( __( 'Split Text by %s', 'novamotion' ), by[ split ] || split ) ];
	if ( masks[ mask ] ) parts.push( sprintf( __( 'mask each %s', 'novamotion' ), masks[ mask ] ) );
	parts.push( presetOf( container ) );
	return parts.join( ' · ' );
}

let redrawQueued = false;

/** Redraw on the next frame, however many times it is asked for. */
export function redrawSoon() {
	if ( redrawQueued ) return;
	redrawQueued = true;
	window.requestAnimationFrame( () => {
		redrawQueued = false;
		hooks.update();
	} );
}

/**
 * After an edit: have the canvas rebuild what changed now, not after its
 * debounce (canvas.flush()), show it before Elementor re-renders the element
 * (canvas.rebuild()), and redraw on the next frame rather than at the next
 * 250ms check.
 */
export function soon( container ) {
	try {
		const canvas = canvasApi();
		canvas?.flush?.();
		const node = container && nodeOf( container );
		if ( node ) canvas?.rebuild?.( node );
	} catch ( e ) {}
	redrawSoon();
}

/**
 * Write settings: one Elementor command, one undo step. Never a value the
 * dock computed and that is not a number (see invalid()).
 *
 * @param {Object}              container
 * @param {Record<string, any>} settings
 */
export function write( container, settings ) {
	if ( ! window.$e || ! container ) return;
	const clean = {};
	Object.keys( settings ).forEach( ( key ) => {
		if ( ! invalid( settings[ key ] ) ) clean[ key ] = settings[ key ];
	} );
	if ( ! Object.keys( clean ).length ) return;
	window.$e.run( 'document/elements/settings', {
		container,
		settings: clean,
		options: { external: true },
	} );
	soon( container );
}

/**
 * Several writes as ONE undo step: a gesture that changes more than one
 * element (a group drag, Paste timing, Align) must undo in one go.
 *
 * Elementor closes a settings command's history step lazily, and a command
 * that follows joins the step that is still open, all under the step the
 * FIRST of them began in. So the waiting ones are logged before the step
 * opens (an edit just before keeps its own step) and again before it closes
 * (this step's writes land in it). Without that, a Delete straight after a
 * drag joined the drag's step, and one undo brought nothing back.
 *
 * @param {() => void} fn The writes.
 */
export function batch( fn ) {
	let log = null;
	flushHistory();
	try {
		log = window.$e.internal( 'document/history/start-log', { type: 'change', title: __( 'Timeline', 'novamotion' ) } );
	} catch ( e ) {}

	try {
		fn();
		flushHistory();
		if ( null !== log ) window.$e.internal( 'document/history/end-log', { id: log } );
	} catch ( e ) {
		if ( null !== log ) {
			try {
				window.$e.internal( 'document/history/delete-log', { id: log } );
			} catch ( x ) {}
		}
	}
}

/** Log the settings writes still waiting as transactions (see batch()). */
function flushHistory() {
	try {
		window.$e.internal( 'document/history/end-transaction' );
	} catch ( e ) {}
}

/** A Timeline rebuilt in the canvas: redraw from its new map at once. */
export function listenTo( doc ) {
	if ( ! doc || doc === state.listening ) return;
	if ( state.listening ) state.listening.removeEventListener( 'novamotion:timeline-built', redrawSoon );
	doc.addEventListener( 'novamotion:timeline-built', redrawSoon );
	state.listening = doc;
}

/**
 * Select an element. Only that: the Motion panel follows the selection, so
 * Elementor's own panel is left as it is.
 *
 * @param {Object} container
 */
export function reveal( container ) {
	if ( ! window.$e || ! container ) return;

	try {
		window.$e.run( 'document/elements/select', { container } );
	} catch ( e ) {}

	// Selecting may move the keyboard to Elementor's panel; the dock's own
	// keys (space, arrows) should still act on what was just clicked.
	window.setTimeout( () => {
		if ( ui.root && state.shown ) ui.root.focus( { preventScroll: true } );
	}, 0 );
}
