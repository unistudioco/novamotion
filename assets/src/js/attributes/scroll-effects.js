/**
 * Scroll Effects' attribute, in JavaScript — src/Elementor/ScrollEffects.php
 * (rows(), props(), value()) for the editor canvas and the conflicts
 * explainer. Same input, same output: keep in step.
 *
 * The rows and the directions each offers come from PHP
 * (Vocabulary::export(): `scrollFxRows`), and the property each row drives
 * from `scrollFx`, so the two sides cannot drift apart on the tables.
 */
import { has, isNumeric, join, number, toFloat } from './php.js';

const DEFAULT_SPEED = 4;

/** ScrollEffects::clamp_int(): a whole number inside a range. */
function clampInt( value, fallback, min, max ) {
	const n = isNumeric( value ) ? Math.sign( toFloat( value ) ) * Math.round( Math.abs( toFloat( value ) ) ) : fallback;
	return Math.max( min, Math.min( max, n ) );
}

/**
 * The rows that are switched on, cleaned — ScrollEffects::rows().
 *
 * @param {Object} vocab Vocabulary::export().
 * @param {Object} s     The element's display settings.
 * @return {Object} row => { dir, speed, from, to } (insertion order is the row order).
 */
export function rows( vocab, s ) {
	const out = {};
	if ( 'yes' !== ( s.nm_scroll_fx ?? '' ) ) return out;

	Object.keys( vocab.scrollFxRows || {} ).forEach( ( row ) => {
		const key = 'nm_sfx_' + row;
		if ( 'yes' !== ( s[ key ] ?? '' ) ) return;

		const directions = vocab.scrollFxRows[ row ];
		const dir = s[ key + '_dir' ] ?? '';
		const speed = s[ key + '_speed' ] ?? '';
		const from = clampInt( s[ key + '_from' ] ?? '', 0, 0, 99 );
		let to = clampInt( s[ key + '_to' ] ?? '', 100, 1, 100 );
		if ( to <= from ) to = from + 1;

		out[ row ] = {
			dir: 'string' === typeof dir && directions.includes( dir ) ? dir : directions[ 0 ],
			speed: number( isNumeric( speed ) ? Math.max( 0, Math.min( 10, toFloat( speed ) ) ) : DEFAULT_SPEED ),
			from,
			to,
		};
	} );

	return out;
}

/** The motion properties the switched-on rows drive — ScrollEffects::props(). */
export function props( vocab, s ) {
	const list = [];
	Object.keys( rows( vocab, s ) ).forEach( ( row ) => {
		const prop = has( vocab.scrollFx, row ) ? vocab.scrollFx[ row ] : '';
		if ( '' !== prop && ! list.includes( prop ) ) list.push( prop );
	} );
	return list;
}

/** The `data-nm-scroll` value, or '' — ScrollEffects::value(). */
export function value( vocab, s, resolved ) {
	const off = resolved.off && 'object' === typeof resolved.off ? resolved.off : {};
	const lostRaw = resolved.skip?.scroll_fx ?? [];
	const lost = ( Array.isArray( lostRaw ) ? lostRaw : Object.values( lostRaw || {} ) ).map( String );

	if ( off.scroll_fx ) return '';

	const parts = [];
	const active = rows( vocab, s );

	Object.keys( active ).forEach( ( row ) => {
		if ( lost.includes( vocab.scrollFx[ row ] ) ) return;
		const r = active[ row ];
		parts.push( row + ': ' + r.dir + ' ' + r.speed + ' ' + r.from + ' ' + r.to );
	} );

	if ( ! parts.length ) return '';
	if ( 'page' === ( s.nm_sfx_relative ?? '' ) ) parts.push( 'relative: page' );

	return join( parts );
}
