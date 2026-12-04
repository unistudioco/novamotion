/**
 * The Motion panel's effects: what each one is in the element's settings.
 *
 * An effect is not stored as an effect. It is the settings that already
 * exist: an Appear is the Entrance type, Sticky is its switch. So the list is
 * read from the settings each time, and adding, editing or removing an effect
 * writes those same settings. Hiding one (the eye) switches it off and
 * remembers, in the hidden `nm_off`, the value that switches it back on — so
 * an effect hidden with the eye writes nothing on the page: its switch is
 * off.
 *
 * The kinds are registered with the panel's registry (registry.js), NovaMotion
 * Pro's beside these: what a kind is is documented there.
 *
 * Scroll Effects and SVG Draw are kinds like the others, edited in the same
 * editor: Scroll Effects' six rows are popovers (as Stagger is), SVG Draw's
 * rows are laid out as Appear's, with the notes the canvas gives.
 *
 * Ported from ns-framework assets/src/js/motion-editor/effects.js
 * (@62ac893), free kinds only: Leave (Animation Out), Cursor, Scroll
 * Keyframes, Scroll Pin, Horizontal Track, Text on Scroll, Image Distortion
 * and the Custom (Keyframes) entrance are NovaMotion Pro's, registered by it.
 */
import { __, _n, sprintf } from '../lib/i18n.js';
import { controlsOf, get, optionLabel, visible, write } from './elementor.js';
import { allKinds, defineAddGroup, addEntry, addList, extraConflict, kindOf, registerEffectKind } from './registry.js';

const prefix = ( ...list ) => ( name ) => list.some( ( p ) => name === p || name.startsWith( p + '_' ) );

/** The icon an Appear reads as. */
function appearIcon( c ) {
	if ( 'split' === get( c, 'nm_type' ) ) return 'text-effects';
	const effect = String( get( c, 'nm_effect' ) || '' );
	if ( effect.startsWith( 'blur' ) ) return 'blur';
	if ( /-up$|^rise|^slide/.test( effect ) ) return 'rise-up';
	return 'fade';
}

/** The free kinds, in the Add list's order. */
export function registerFreeKinds() {
	defineAddGroup( 'appear', __( 'Appear & leave', 'novamotion' ) );
	defineAddGroup( 'loop', __( 'Loop', 'novamotion' ) );
	defineAddGroup( 'sequence', __( 'Sequence', 'novamotion' ) );
	defineAddGroup( 'interaction', __( 'Interaction', 'novamotion' ) );
	defineAddGroup( 'scroll', __( 'Scroll', 'novamotion' ) );

	const timing = __( 'Timing', 'novamotion' );
	const advanced = __( 'Advanced', 'novamotion' );

	registerEffectKind( 'appear', {
		label: __( 'Appear', 'novamotion' ),
		key: 'nm_type',
		on: 'reveal',
		active: ( c ) => [ 'reveal', 'split' ].includes( get( c, 'nm_type' ) ),
		icon: appearIcon,
		name: ( c ) => {
			if ( 'split' === get( c, 'nm_type' ) ) return __( 'Text Effects', 'novamotion' );
			return optionLabel( c, 'nm_effect', get( c, 'nm_effect' ) ) || __( 'Appear', 'novamotion' );
		},
		owns: prefix( 'nm_type', 'nm_effect', 'nm_split', 'nm_duration', 'nm_delay', 'nm_ease', 'nm_plays', 'nm_selector', 'nm_stagger' ),
		groups: [
			[ '', [ 'nm_effect', '@textfx', 'nm_split_mask', 'nm_plays' ] ],
			[ timing, [ 'nm_duration', 'nm_delay', 'nm_ease' ] ],
			[ advanced, [ 'nm_stagger', 'nm_selector', 'nm_position' ] ],
		],
		playable: true,
	} );
	// The Add list's Appear entries: each an effect from the library.
	addEntry( 'appear', { kind: 'appear', label: __( 'Fade in', 'novamotion' ), icon: 'fade', values: { nm_type: 'reveal', nm_effect: 'fade' } } );
	addEntry( 'appear', { kind: 'appear', label: __( 'Rise in', 'novamotion' ), icon: 'rise-up', values: { nm_type: 'reveal', nm_effect: 'fade-up' } } );
	addEntry( 'appear', { kind: 'appear', label: __( 'Text Effects', 'novamotion' ), icon: 'text-effects', values: { nm_type: 'split' } } );

	// A Container that plays its children in order: the Timeline (the same
	// setting as Appear, nm_type, so a Container has one or the other). The
	// Sequence section and the Timeline dock show what it plays.
	registerEffectKind( 'timeline', {
		label: __( 'Timeline', 'novamotion' ),
		group: 'sequence',
		key: 'nm_type',
		on: 'timeline',
		active: ( c ) => 'timeline' === get( c, 'nm_type' ),
		icon: () => 'clips',
		owns: prefix( 'nm_timeline' ),
		groups: [
			[ '', [ 'nm_timeline_trigger', 'nm_timeline_replay', 'nm_timeline_delay' ] ],
			[ __( 'Repeat', 'novamotion' ), [ '@repeat', 'nm_timeline_hold', 'nm_timeline_fade', 'nm_timeline_gap' ] ],
			[ advanced, [ 'nm_timeline_reduced' ] ],
		],
		// Containers only: a Timeline plays the elements inside it.
		needs: ( c ) => 'container' === c.model?.get?.( 'elType' ),
		needsText: __( 'Only a Container can be a Timeline', 'novamotion' ),
	} );

	registerEffectKind( 'loop', {
		label: __( 'Loop', 'novamotion' ),
		group: 'loop',
		key: 'nm_loop_on',
		icon: () => 'loop',
		name: ( c ) => optionLabel( c, 'nm_loop', get( c, 'nm_loop' ) ) || __( 'Loop', 'novamotion' ),
		owns: prefix( 'nm_loop' ),
		groups: [
			[ '', [ 'nm_loop', 'nm_loop_amount', 'nm_loop_shine', 'nm_loop_reverse' ] ],
			[ timing, [ 'nm_loop_duration', 'nm_loop_gap', 'nm_loop_count', 'nm_loop_offset', 'nm_loop_random' ] ],
			// Wave Through Children: not in the source panel, which left it in Elementor's panel only.
			[ advanced, [ 'nm_loop_organic', 'nm_loop_origin_x', 'nm_loop_origin_y', 'nm_loop_play', 'nm_loop_wave', 'nm_loop_wave_delay' ] ],
		],
		playable: true,
	} );

	registerEffectKind( 'hover', {
		label: __( 'Hover / Click', 'novamotion' ),
		group: 'interaction',
		key: 'nm_interaction',
		on: 'hover',
		active: ( c ) => !! get( c, 'nm_interaction' ),
		icon: () => 'hover-click',
		name: ( c ) => optionLabel( c, 'nm_interaction_effect', get( c, 'nm_interaction_effect' ) ) || __( 'Hover / Click', 'novamotion' ),
		owns: prefix( 'nm_interaction' ),
		groups: [
			[ '', [ 'nm_interaction', 'nm_interaction_effect', 'nm_interaction_on', 'nm_interaction_hidden', 'nm_interaction_hidden_touch' ] ],
			[ timing, [ 'nm_interaction_duration', 'nm_interaction_ease' ] ],
			[ advanced, [ 'nm_interaction_selector' ] ],
		],
	} );
	registerEffectKind( 'follow', {
		label: __( 'Mouse Follow', 'novamotion' ),
		group: 'interaction',
		key: 'nm_mouse_track',
		icon: () => 'mouse-follow',
		owns: prefix( 'nm_mouse_track' ),
		groups: [ [ '', [ 'nm_mouse_track_dir', 'nm_mouse_track_strength', 'nm_mouse_track_rel', 'nm_mouse_track_smooth' ] ] ],
	} );
	registerEffectKind( 'tilt', {
		label: __( '3D Tilt', 'novamotion' ),
		group: 'interaction',
		key: 'nm_mouse_tilt',
		icon: () => 'perspective',
		owns: prefix( 'nm_mouse_tilt' ),
		groups: [ [ '', [ 'nm_mouse_tilt_max', 'nm_mouse_tilt_scale', 'nm_mouse_tilt_speed', 'nm_mouse_tilt_glare', 'nm_mouse_tilt_depth' ] ] ],
	} );
	registerEffectKind( 'magnet', {
		label: __( 'Magnetic', 'novamotion' ),
		group: 'interaction',
		key: 'nm_mouse_magnet',
		icon: () => 'magnet',
		owns: prefix( 'nm_mouse_magnet' ),
		groups: [ [ '', [ 'nm_mouse_magnet_strength', 'nm_mouse_magnet_reach' ] ] ],
	} );

	registerEffectKind( 'sticky', {
		label: __( 'Sticky', 'novamotion' ),
		group: 'scroll',
		key: 'nm_sticky',
		icon: () => 'sticky',
		owns: prefix( 'nm_sticky' ),
		pins: ( c ) => isOn( c, 'sticky' ),
		groups: [
			[ '', [ 'nm_sticky_offset', 'nm_sticky_offset_up', 'nm_sticky_boundary', 'nm_sticky_boundary_selector', 'nm_sticky_boundary_end' ] ],
			[ advanced, [ 'nm_sticky_pin_spacing', 'nm_sticky_zindex', 'nm_sticky_markers' ] ],
		],
	} );
	registerEffectKind( 'speed', {
		label: __( 'Scroll Speed', 'novamotion' ),
		group: 'scroll',
		key: 'nm_velocity_skew',
		icon: () => 'caret-circle-double-down',
		owns: prefix( 'nm_velocity_skew' ),
		groups: [ [ '', [ 'nm_velocity_skew_max' ] ] ],
	} );
	// Six fixed rows, each a popover (direction, speed or level, range) as
	// Stagger is; turning one on or off never takes the effect off the list,
	// only removing it there does.
	registerEffectKind( 'scrollfx', {
		label: __( 'Scroll Effects', 'novamotion' ),
		group: 'scroll',
		key: 'nm_scroll_fx',
		icon: () => 'scroll-effects',
		owns: prefix( 'nm_scroll_fx', 'nm_sfx' ),
		groups: [
			[ '', [ 'nm_sfx_y', 'nm_sfx_x', 'nm_sfx_fade', 'nm_sfx_blur', 'nm_sfx_rot', 'nm_sfx_scale' ] ],
			[ advanced, [ 'nm_sfx_relative' ] ],
		],
	} );

	// Listed in the Appear group, after Text Effects.
	registerEffectKind( 'draw', {
		label: __( 'SVG Draw', 'novamotion' ),
		group: 'appear',
		key: 'nm_draw',
		icon: () => 'scribble',
		owns: prefix( 'nm_draw' ),
		groups: [
			[ '', [ 'nm_draw_start', 'nm_draw_dir', 'nm_draw_fill', 'nm_draw_once' ] ],
			[ timing, [ 'nm_draw_duration', 'nm_draw_delay', 'nm_draw_ease' ] ],
			[ advanced, [ 'nm_draw_stagger', 'nm_draw_target' ] ],
		],
		notes: drawNotes,
		playable: true,
	} );
}

/** The element as drawn in the canvas, or null. */
const canvasEl = ( c ) => c?.view?.el || null;

/**
 * What SVG Draw's editor says under its rows, from the element as the canvas
 * drew it:
 *   - it holds an `<img src="….svg">` and no inline `<svg>`: the browser
 *     gives page script no access to an SVG loaded as an image, so it cannot
 *     be drawn (and what to do instead);
 *   - the engine left shapes undrawn for want of a stroke
 *     (`data-nm-draw-skipped`): fill-only artwork has no outline to draw.
 *
 * @param {Object} c The element's container.
 * @return {string[]}
 */
function drawNotes( c ) {
	const el = canvasEl( c );
	if ( ! el?.querySelector ) return [];
	const notes = [];
	const image = ! el.querySelector( 'svg' ) && Array.from( el.querySelectorAll( 'img' ) ).some( ( img ) => /\.svg(\?|#|$)|^data:image\/svg\+xml/i.test( img.getAttribute( 'src' ) || '' ) );
	if ( image ) {
		notes.push( __( 'This SVG is an image and cannot be drawn — use the Icon widget with an uploaded SVG, or paste the SVG into an HTML widget', 'novamotion' ) );
	}
	const skipped = parseInt( el.getAttribute( 'data-nm-draw-skipped' ) || '0', 10 );
	if ( Number.isFinite( skipped ) && skipped > 0 ) {
		/* translators: %d: how many shapes have no stroke. */
		notes.push( sprintf( _n( 'Needs a stroke: %d shape has no stroke and is not drawn. Fill-only artwork has no outline to draw.', 'Needs a stroke: %d shapes have no stroke and are not drawn. Fill-only artwork has no outline to draw.', skipped, 'novamotion' ), skipped ) );
	}
	return notes;
}

const keyOf = ( kind, c ) => ( 'function' === typeof kind.key ? kind.key( c ) : kind.key );
const onOf = ( kind, c ) => ( 'function' === typeof kind.on ? kind.on( c ) : ( kind.on || 'yes' ) );
const valuesOf = ( v, c ) => ( 'function' === typeof v ? v( c ) : v ) || {};

/** Whether the element has the kind's controls at all. */
export function supports( c, id ) {
	const kind = kindOf( id );
	if ( ! kind || ! controlsOf( c )[ keyOf( kind, c ) ] ) return false;
	return 'timeline' !== id || 'container' === c.model?.get?.( 'elType' );
}

export function isOn( c, id ) {
	const kind = kindOf( id );
	if ( ! kind ) return false;
	if ( kind.active ) return !! kind.active( c );
	return 'yes' === get( c, keyOf( kind, c ) ) && visible( c, keyOf( kind, c ) );
}

/** The kinds switched off with the eye, and the value each comes back with. */
function hidden( c ) {
	const out = {};
	String( get( c, 'nm_off' ) || '' ).split( ',' ).forEach( ( pair ) => {
		const at = pair.indexOf( ':' );
		if ( at > 0 ) out[ pair.slice( 0, at ) ] = pair.slice( at + 1 );
	} );
	return out;
}

const hiddenValue = ( map ) => Object.keys( map ).map( ( k ) => k + ':' + map[ k ] ).join( ',' );

/**
 * The element's effects, in the Add list's order: on ones, and the ones the
 * eye switched off (`off: true`).
 *
 * @return {{ id: string, name: string, icon: string, off: boolean, playable: boolean }[]}
 */
export function effectsOf( c ) {
	if ( ! c ) return [];
	const off = hidden( c );
	return allKinds().filter( ( [ id ] ) => supports( c, id ) && ( isOn( c, id ) || off[ id ] ) ).map( ( [ id, kind ] ) => ( {
		id,
		// A hidden effect keeps its settings, so its name too.
		name: kind.name ? kind.name( c ) : kind.label,
		icon: kind.icon( c ),
		off: ! isOn( c, id ),
		playable: !! kind.playable,
	} ) );
}

/**
 * Whether the element has motion to copy or remove: an effect in the list
 * (Scroll Effects and SVG Draw are effects of it like the others).
 */
export function hasMotionSet( c ) {
	return !! c && effectsOf( c ).length > 0;
}

/** Whether something on the element pins it (Sticky, or a kind that says so). */
const pinner = ( c, except ) => allKinds().find( ( [ id, kind ] ) => id !== except && kind.pins && supports( c, id ) && kind.pins( c ) );
const mouse = ( c ) => [ 'follow', 'tilt', 'magnet' ].some( ( id ) => isOn( c, id ) );

/**
 * Effects that cannot run together, as Elementor\Conflicts decides at render
 * time (the whole effect is skipped, not one property): one pin per element;
 * no Mouse effect on a pinned element; Mouse Follow or Magnetic. What is
 * already on wins, so the Add list greys out the other and says why.
 */
const CONFLICTS = {
	// One setting: a Container is a Timeline or has an Appear, not both.
	timeline: ( c ) => isOn( c, 'appear' ) && __( 'Remove its Appear effect first: a Timeline replaces it', 'novamotion' ),
	appear: ( c ) => 'timeline' === get( c, 'nm_type' ) && __( 'This Container is a Timeline: it plays the elements inside it', 'novamotion' ),
	sticky: ( c ) => {
		const pin = pinner( c, 'sticky' );
		/* translators: %s: the effect that pins the element, e.g. Scroll Pin. */
		if ( pin ) return sprintf( __( '%s already pins this element', 'novamotion' ), pin[ 1 ].label );
		return mouse( c ) && __( 'A Mouse effect moves this element: a pin would switch it off', 'novamotion' );
	},
	follow: ( c ) => ( pinner( c ) && __( 'This element is pinned: Mouse effects would not run', 'novamotion' ) )
		|| ( isOn( c, 'magnet' ) && __( 'Magnetic already moves this element', 'novamotion' ) ),
	magnet: ( c ) => ( pinner( c ) && __( 'This element is pinned: Mouse effects would not run', 'novamotion' ) )
		|| ( isOn( c, 'follow' ) && __( 'Mouse Follow already moves this element', 'novamotion' ) ),
	tilt: ( c ) => pinner( c ) && __( 'This element is pinned: Mouse effects would not run', 'novamotion' ),
};

/**
 * Why the kind cannot be added next to what is on, or ''.
 *
 * @param {Object} c
 * @param {string} id
 * @param {Object} [entry] The Add entry (a kind can have several).
 */
export function blockedBy( c, id, entry ) {
	const kind = kindOf( id );
	const rule = CONFLICTS[ id ];
	return ( rule && rule( c ) ) || ( kind?.blockedBy && kind.blockedBy( c ) ) || extraConflict( id, c, entry ) || '';
}

/** Whether the kind can be added now (no conflict, what it needs is there). */
export function canAdd( c, id ) {
	const kind = kindOf( id );
	if ( ! kind || ! supports( c, id ) || isOn( c, id ) || blockedBy( c, id ) ) return false;
	return ! kind.needs || kind.needs( c );
}

/** The Add list's groups and their entries. */
export const addGroups = () => addList();

/** Add an effect: its switch on, plus what the kind and the Add entry write. */
export function add( c, entry ) {
	const kind = kindOf( entry.kind );
	const values = Object.assign( { [ keyOf( kind, c ) ]: onOf( kind, c ) }, valuesOf( kind.add, c ), valuesOf( entry.values, c ) );
	const off = hidden( c );
	if ( off[ entry.kind ] ) {
		delete off[ entry.kind ];
		values.nm_off = hiddenValue( off );
	}
	write( c, values );
}

/** The eye: switch an effect off and remember how to switch it back on, or the reverse. */
export function toggle( c, id ) {
	const kind = kindOf( id );
	const off = hidden( c );
	const key = keyOf( kind, c );
	if ( off[ id ] ) {
		const value = off[ id ];
		delete off[ id ];
		write( c, { [ key ]: value, nm_off: hiddenValue( off ) } );
	} else {
		off[ id ] = String( get( c, key ) || onOf( kind, c ) );
		write( c, { [ key ]: '', nm_off: hiddenValue( off ) } );
	}
}

/** Remove an effect: every setting it owns back to its default. */
export function remove( c, id ) {
	const kind = kindOf( id );
	const controls = controlsOf( c );
	const values = {};
	Object.keys( controls ).forEach( ( name ) => {
		if ( kind.owns( name ) && controls[ name ] && undefined !== controls[ name ].default && 'section' !== controls[ name ].type ) {
			values[ name ] = JSON.parse( JSON.stringify( controls[ name ].default ) );
		}
	} );
	values[ keyOf( kind, c ) ] = 'yes' === onOf( kind, c ) ? '' : ( controls[ keyOf( kind, c ) ]?.default ?? '' );
	const off = hidden( c );
	if ( off[ id ] ) {
		delete off[ id ];
		values.nm_off = hiddenValue( off );
	}
	write( c, values );
}
