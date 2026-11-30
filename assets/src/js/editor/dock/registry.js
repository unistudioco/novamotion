/**
 * The Timeline dock's extension points, `novaMotion.dock.register*`.
 *
 * The dock draws what is free: a row per child with its In bar, Loop bar and
 * stagger pieces, the ruler, the playhead. NovaMotion Pro adds the rest
 * through these, never by editing the dock:
 *
 *   registerPart( name, { draw( lane, row, entry, kit ), legend, ... } )
 *       A kind of bar on a row (Out, clips, keyframes). `draw` runs for every
 *       row, after the In and Loop bars, and appends to the row's `lane`;
 *       `row` is the engine's map row (`_nmTimelineMap.rows`), `entry` is
 *       { line, row, container, in }, `kit` is { el, x, position, lab, fmt,
 *       round, state }. `legend` ({ key, label }) adds an entry to the
 *       footer's key (class nm-dock__swatch--{key}). Reserved for the editing
 *       tools (Q-021b): drag, commit, ease, copy.
 *   registerMode( name, { match( selection ), map( host ), label( t ), step } )
 *       Another thing the dock follows besides a Timeline (a section's scroll
 *       animations): `match` returns the host container for a selection, or
 *       null; `map` returns that host's map (with a `tl` clock handle, see
 *       kit/handle.js) or null while there is none; `label` formats a time
 *       for the ruler and the clock; `step` is the snap step.
 *   registerTool( { id, icon, label, action(), active() } )
 *       A button in the header's tools.
 *   registerMenu( ( entry, part, extra ) => [ { label, icon, keys, action,
 *       danger, disabled, title } | 'sep' ] )
 *       Items for the right-click menu of a bar.
 *
 * Each returns a function that takes the registration back. A registration
 * after the dock is built redraws it (`changed`).
 */
const parts = new Map();
export const modes = new Map();
const tools = new Map();
const menus = [];
const listeners = [];

/** The dock hears registrations that come late. */
export function changed( fn ) {
	listeners.push( fn );
}

const notify = () => listeners.forEach( ( fn ) => fn() );

function add( map, name, def ) {
	if ( ! name || ! def || 'object' !== typeof def ) return () => {};
	map.set( String( name ), def );
	notify();
	return () => {
		if ( map.get( String( name ) ) === def ) {
			map.delete( String( name ) );
			notify();
		}
	};
}

export const registerPart = ( name, def ) => add( parts, name, def );
export const registerMode = ( name, def ) => add( modes, name, def );

export function registerTool( def ) {
	return add( tools, def?.id, def );
}

export function registerMenu( fn ) {
	if ( 'function' !== typeof fn ) return () => {};
	menus.push( fn );
	notify();
	return () => {
		const at = menus.indexOf( fn );
		if ( at > -1 ) menus.splice( at, 1 );
	};
}

export const partList = () => Array.from( parts.values() );
export const partOf = ( name ) => parts.get( String( name ) ) || null;
export const toolList = () => Array.from( tools.values() );
export const menuList = () => menus.slice();
