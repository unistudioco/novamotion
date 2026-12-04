/**
 * Settings ⇄ Motion Spec in the editor — the JavaScript twin of
 * src/Spec/Mapper.php, field by field from the one table (fields.js).
 *
 * The round trip is exact: fromSettings() then toSettings() gives back every
 * setting the table knows as it was stored, a Sequence Position stored as
 * text that is not the plain form of its seconds included (README.md,
 * "Position").
 */
import { asNumber, clean, engineAt, isObject, same, seconds, text, LIMITS } from './clean.js';
import { fields, get, has, put, under } from './fields.js';
import { rows as scrollRows } from '../attributes/scroll-effects.js';

/** The eye's stored pairs, "kind:value,kind:value", as kind => value. */
function parseOff( s ) {
	const out = {};
	String( s ).split( ',' ).forEach( ( pair ) => {
		const at = pair.indexOf( ':' );
		if ( at > 0 ) out[ pair.slice( 0, at ) ] = pair.slice( at + 1 );
	} );
	return out;
}

/**
 * A setting's value as a Spec value, or null when it cannot be read.
 *
 * @param {Object} f       The field.
 * @param {*}      setting The stored value.
 * @param {string} [ref]   Its global colour, when linked.
 */
export function toSpec( f, setting, ref = '' ) {
	switch ( f.base ) {
		case 'bool':
			return String( f.on || 'yes' ) === setting;
		case 'number':
		case 'int': {
			if ( '' === setting || null === setting || undefined === setting ) return '';
			const n = asNumber( setting );
			return null === n ? setting : n;
		}
		case 'slider': {
			const size = isObject( setting ) ? setting.size : setting;
			if ( '' === size || null === size || undefined === size ) return '';
			const n = asNumber( size );
			return null === n ? size : n;
		}
		case 'color':
			if ( ref ) return { global: ref };
			return 'string' === typeof setting ? setting : null;
		case 'effects':
			return [];
		case 'markers': {
			if ( '' === setting || null === setting || undefined === setting ) return [];
			let list = setting;
			if ( 'string' === typeof setting ) {
				try {
					list = JSON.parse( setting );
				} catch ( e ) {
					return null;
				}
			}
			return list && 'object' === typeof list ? list : null;
		}
		case 'off':
			return 'string' === typeof setting ? parseOff( setting ) : null;
		case 'list':
			if ( '' === setting || null === setting || undefined === setting ) return [];
			return Array.isArray( setting ) ? [ ...setting ] : null;
		case 'json':
			if ( '' === setting || null === setting || undefined === setting ) return null;
			if ( 'string' !== typeof setting ) return setting;
			try {
				return JSON.parse( setting );
			} catch ( e ) {
				return null;
			}
		default:
			return [ 'string', 'number' ].includes( typeof setting ) ? String( setting ) : null;
	}
}

/**
 * A (clean) Spec value as the setting its control stores.
 *
 * @param {Object} f
 * @param {*}      value
 */
export function toSetting( f, value ) {
	switch ( f.base ) {
		case 'bool':
			return true === value ? String( f.on || 'yes' ) : '';
		case 'slider':
			return { unit: String( ( isObject( f.setting_default ) && f.setting_default.unit ) || 'px' ), size: value, sizes: [] };
		case 'color':
			return 'string' === typeof value ? value : '';
		case 'markers':
			return Array.isArray( value ) && value.length ? JSON.stringify( value ) : '';
		case 'off':
			return Object.keys( isObject( value ) ? value : {} ).map( ( k ) => k + ':' + value[ k ] ).join( ',' );
		case 'json':
			// Mapper::to_setting(): a control that stores an array keeps the array.
			if ( 'array' === f.store ) return Array.isArray( value ) || isObject( value ) ? value : [];
			return null === value || undefined === value || '' === value ? '' : JSON.stringify( value );
		default:
			return value;
	}
}

/** The Spec value of a field's default. */
export const defaultValue = ( f ) => toSpec( f, undefined === f.setting_default ? '' : f.setting_default );

const copy = ( v ) => ( undefined === v ? v : JSON.parse( JSON.stringify( v ) ) );

function readPosition( node, f, setting ) {
	if ( ! [ 'string', 'number' ].includes( typeof setting ) ) return;
	const s = String( setting );
	let at = engineAt( s );
	if ( null === at ) return;
	at = Math.min( 'number' === typeof f.max ? f.max : 600, Math.max( 'number' === typeof f.min ? f.min : 0, at ) );
	put( node, f.path, at );
	if ( seconds( at ) !== s ) put( node, f.raw, text( s, LIMITS.position ) );
}

function writePosition( node, f, merge ) {
	const hasAt = has( node, f.path );
	const hasRaw = has( node, f.raw );
	if ( ! hasAt && ! hasRaw ) return merge ? null : String( f.setting_default ?? '' );
	const at = get( node, f.path );
	const raw = get( node, f.raw );
	if ( hasAt && null === at ) return '';
	if ( 'string' === typeof raw && ( ! hasAt || engineAt( raw ) === Number( at ) ) ) return raw;
	return 'number' === typeof at ? seconds( at ) : '';
}

/**
 * The Scroll Effects that run, as the Spec's list — Mapper::read_effects().
 * The cleaning is attributes/scroll-effects.js rows(), the twin of
 * ScrollEffects::rows(), told the rows by the field (printed by PHP).
 */
export function readEffects( f, settings ) {
	const on = scrollRows( { scrollFxRows: isObject( f.rows ) ? f.rows : {} }, settings );
	return Object.keys( on ).map( ( type ) => ( { type, dir: on[ type ].dir, speed: Number( on[ type ].speed ), range: [ on[ type ].from, on[ type ].to ] } ) );
}

/** A clean list of Scroll Effects as the settings it is stored in — Mapper::write_effects(). */
export function writeEffects( f, list ) {
	const byType = {};
	( Array.isArray( list ) ? list : [] ).forEach( ( item ) => {
		if ( isObject( item ) && 'string' === typeof item.type ) byType[ item.type ] = item;
	} );
	const out = { nm_scroll_fx: Object.keys( byType ).length ? 'yes' : '' };
	Object.keys( isObject( f.rows ) ? f.rows : {} ).forEach( ( row ) => {
		const key = 'nm_sfx_' + row;
		const item = byType[ row ];
		const span = item && Array.isArray( item.range ) ? item.range : [];
		out[ key ] = item ? 'yes' : '';
		out[ key + '_dir' ] = item && undefined !== item.dir ? item.dir : f.rows[ row ][ 0 ];
		out[ key + '_speed' ] = item && undefined !== item.speed ? item.speed : 4;
		out[ key + '_from' ] = undefined !== span[ 0 ] ? span[ 0 ] : 0;
		out[ key + '_to' ] = undefined !== span[ 1 ] ? span[ 1 ] : 100;
	} );
	return out;
}

/**
 * Settings as a Spec node: every field whose value differs from its
 * default, at its path. Read leniently (a choice an extension that is
 * switched off owns is kept).
 *
 * @param {Object} settings Setting key => value; `__globals__` for global colours.
 * @return {Object}
 */
export function fromSettings( settings ) {
	const s = settings || {};
	const globals = isObject( s.__globals__ ) ? s.__globals__ : {};
	const node = {};
	fields().forEach( ( f, path ) => {
		if ( 'position' === f.base ) {
			readPosition( node, f, s[ f.key ] ?? '' );
			return;
		}
		if ( 'effects' === f.base ) {
			const c = clean( f, readEffects( f, s ), true );
			if ( c.keep && c.value.length ) put( node, path, copy( c.value ) );
			return;
		}
		const ref = 'color' === f.base && 'string' === typeof globals[ f.key ] ? globals[ f.key ] : '';
		if ( ! Object.prototype.hasOwnProperty.call( s, f.key ) && ! ref ) return;
		const value = toSpec( f, s[ f.key ] ?? '', ref );
		if ( null === value ) return;
		const c = clean( f, value, true );
		if ( c.keep && ! same( c.value, defaultValue( f ) ) ) put( node, path, copy( c.value ) );
	} );
	return node;
}

/**
 * A (validated) Spec node as settings.
 *
 * @param {Object} node
 * @param {Object} [options]
 *        mode    'replace' (default): a field the node leaves out goes back
 *                to its default; 'merge': only the fields it names (null =
 *                back to the default)
 *        scope   replace only fields under these paths
 *        except  fields left untouched
 * @return {Object} Setting key => value; `__globals__` for colours.
 */
export function toSettings( node, options = {} ) {
	const merge = 'merge' === options.mode;
	const scope = Array.isArray( options.scope ) ? options.scope : [];
	const except = Array.isArray( options.except ) ? options.except : [];
	const out = {};
	const globals = {};
	fields().forEach( ( f, path ) => {
		if ( except.includes( path ) || ( scope.length && ! under( path, scope ) ) ) return;
		if ( 'position' === f.base ) {
			const p = writePosition( node, f, merge );
			if ( null !== p ) out[ f.key ] = p;
			return;
		}
		const present = has( node, path );
		if ( merge && ! present ) return;
		const value = present ? get( node, path ) : null;
		if ( 'effects' === f.base ) {
			Object.assign( out, writeEffects( f, value ) );
			return;
		}
		out[ f.key ] = null === value ? copy( f.setting_default ?? '' ) : toSetting( f, value );
		if ( 'color' === f.base ) globals[ f.key ] = isObject( value ) ? String( value.global || '' ) : '';
	} );
	if ( Object.keys( globals ).length ) out.__globals__ = globals;
	return out;
}
