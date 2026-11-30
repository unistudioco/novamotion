/**
 * Copy, paste and delete a part of an element's animation, and copy / paste a
 * Timeline's timing.
 *
 * A part (Animation In, Then Loop, or one NovaMotion Pro registered) is a set
 * of settings. Copy keeps them (in localStorage, so another editor tab or the
 * next session can paste them); Paste writes them to another element in one
 * undo step; Delete clears the part. Pasting an In keeps the target's own
 * timing: its place in the sequence and its Timeline settings are not part of
 * it.
 *
 * Timing is every row's place and length, in order, from one Timeline to
 * another: the second plays to the first's rhythm, keeping its own looks.
 *
 * A part Pro registered takes part through registerPart (registry.js):
 * `copy( entry ) -> { keys, on }` (the settings that make it up, and
 * settings to force on when pasted), `remove( entry ) -> settings` (what
 * deleting it writes), `timing( entry )` (what to keep of it with the
 * timing) and `pasteTiming( entry, data, settings )`.
 *
 * Ported from ns-framework assets/dist/js/timeline-dock.js (@62ac893),
 * lines 5413-5496 (clipboard, partKeys, copyPart, pastePart), 5622-5630
 * (deletePart) and 5933-5979 (timingRows, timingClip, copyTiming,
 * pasteTiming). Scroll Animation and Out are NovaMotion Pro's.
 */
import { __ } from '../../lib/i18n.js';
import { controlsOf } from '../elementor.js';
import { batch, nameOf, setting, write } from './glue.js';
import { partEntries, partOf } from './registry.js';
import { settingsOf } from './commit.js';
import { state, ui } from './state.js';
import { round } from './util.js';

const CLIP = 'novaMotionDockClipboard';
const TIMING = 'novaMotionDockTiming';

/** The part of a row as a name: Animation In, Then Loop, or a registered part's label. */
export function partName( part ) {
	if ( 'in' === part ) return __( 'Animation In', 'novamotion' );
	if ( 'loop' === part ) return __( 'Then Loop', 'novamotion' );
	return partOf( part )?.label || '';
}

/** What was copied, { part, from, settings }, or null. */
export function clipboard() {
	try {
		const clip = JSON.parse( window.localStorage.getItem( CLIP ) || 'null' );
		return clip && clip.part && clip.settings ? clip : null;
	} catch ( e ) {
		return null;
	}
}

/**
 * The settings that make up one part. Animation In is the Entrance tab minus
 * its Then Loop, its Timeline settings and its place in the sequence
 * (pasting a look keeps the target's timing); Then Loop is all of its own
 * controls. A registered part says its own.
 *
 * @param {Object} entry
 * @param {string} part
 * @return {{ keys: string[], on?: Record<string, any> }}
 */
function partKeys( entry, part ) {
	if ( 'in' !== part && 'loop' !== part ) {
		const own = partOf( part )?.copy?.( entry );
		return own && Array.isArray( own.keys ) ? own : { keys: [] };
	}

	const controls = controlsOf( entry.container );
	const skip = [ 'raw_html', 'heading', 'divider', 'notice', 'alert', 'button', 'deprecated_notice' ];
	const keys = Object.keys( controls ).filter( ( name ) => {
		const control = controls[ name ];
		if ( ! control || skip.includes( control.type ) ) return false;
		if ( 'loop' === part ) return 0 === name.indexOf( 'nm_loop' );
		return 0 === name.indexOf( 'nm_' )
			&& 'nm_tab_entrance' === control.inner_tab
			&& ! /^nm_(loop|leave|timeline|position|editor_preview)/.test( name );
	} );
	// Turning a part on travels with it: a loop that was off when copied
	// still pastes as on.
	return { keys, on: 'loop' === part ? { nm_loop_on: 'yes' } : {} };
}

export function copyPart( entry, part ) {
	const { keys, on } = partKeys( entry, part );
	const settings = {};
	keys.forEach( ( key ) => {
		const value = setting( entry.container, key );
		if ( undefined !== value ) settings[ key ] = JSON.parse( JSON.stringify( value ) );
	} );
	Object.assign( settings, on || {} );

	try {
		window.localStorage.setItem( CLIP, JSON.stringify( { part, from: nameOf( entry.container ), settings } ) );
	} catch ( e ) {}
}

export function pastePart( entry ) {
	const clip = clipboard();
	if ( ! clip ) return;
	write( entry.container, clip.settings );
	state.active = { id: entry.container.id, part: clip.part };
}

/** In: the element leaves the sequence (no entrance). Then Loop: switched off. */
export function deletePart( entry, part ) {
	let settings = null;
	if ( 'in' === part ) settings = { nm_type: '' };
	else if ( 'loop' === part ) settings = { nm_loop_on: '' };
	else settings = partOf( part )?.remove?.( entry ) || null;
	if ( ! settings ) return;
	write( entry.container, settings );
	state.active = null;
}

/** Whether a part can be copied and pasted: the free two, and the registered that say so. */
export const copyable = ( part ) => 'in' === part || 'loop' === part || 'function' === typeof partOf( part )?.copy;

// ── A Timeline's timing ──────────────────────────────────────────────────

/** The rows of the Timeline shown, in order, that have a bar of their own to time. */
function timingRows() {
	return ( state.map ? state.map.rows : [] )
		.map( ( row ) => Object.values( ui.rows ).find( ( e ) => e.row === row ) || null )
		.filter( ( entry ) => entry && entry.row.in && ! entry.row.sceneHead && ! entry.row.scroll );
}

/** What was copied, { from, rows }, or null. */
export function timingClip() {
	try {
		const clip = JSON.parse( window.localStorage.getItem( TIMING ) || 'null' );
		return clip && Array.isArray( clip.rows ) ? clip : null;
	} catch ( e ) {
		return null;
	}
}

export function copyTiming() {
	const rows = timingRows().map( ( entry ) => {
		const row = { in: entry.row.in.slice() };
		partEntries().forEach( ( [ name, part ] ) => {
			try {
				const data = part.timing?.( entry );
				if ( undefined !== data ) ( row.parts = row.parts || {} )[ name ] = data;
			} catch ( e ) {}
		} );
		return row;
	} );
	try {
		window.localStorage.setItem( TIMING, JSON.stringify( { from: state.host ? nameOf( state.host ) : '', rows } ) );
	} catch ( e ) {}
}

/** Row by row, as far as both Timelines go: one undo step. */
export function pasteTiming() {
	const clip = timingClip();
	if ( ! clip ) return;

	batch( () => {
		timingRows().forEach( ( entry, i ) => {
			const from = clip.rows[ i ];
			if ( ! from || ! Array.isArray( from.in ) ) return;
			const settings = settingsOf( { part: 'in', mode: 'both', entry, from: entry.row.in.slice(), now: [ round( from.in[ 0 ] ), round( from.in[ 1 ] ) ] } );
			Object.keys( from.parts || {} ).forEach( ( name ) => {
				try {
					partOf( name )?.pasteTiming?.( entry, from.parts[ name ], settings );
				} catch ( e ) {}
			} );
			if ( Object.keys( settings ).length ) write( entry.container, settings );
		} );
	} );
}
