/**
 * SVG Draw's attribute, in JavaScript — src/Elementor/Draw.php (values(),
 * value()) for the editor canvas and the Motion panel. Same input, same
 * output: keep in step.
 *
 * The choices and limits come from PHP (Vocabulary::export(): `draw`), so the
 * two sides cannot drift apart on the tables. The Target Selector goes through
 * the Spec's own selector cleaner (spec/clean.js), as PHP does through
 * Spec\Clean::selector().
 */
import { isNumeric, join, number, toText } from './php.js';
import { selector } from '../spec/clean.js';

/** Draw::choice(): a value from an allow-list; the list's first entry (the default) when it is not on it. */
const choice = ( value, allowed ) => ( 'string' === typeof value && allowed.includes( value ) ? value : allowed[ 0 ] );

/** Draw::clamp(): a number inside a range; the fallback when it is not a (finite) number. */
function clamp( value, fallback, min, max ) {
	const n = isNumeric( value ) ? Number( 'number' === typeof value ? value : value.trim() ) : fallback;
	return Number.isFinite( n ) ? Math.max( min, Math.min( max, n ) ) : fallback;
}

/**
 * The settings, cleaned — Draw::values(). Null while the master switch is off.
 *
 * @param {Object} vocab Vocabulary::export().
 * @param {Object} s     The element's display settings.
 * @return {{ start: string, dir: string, duration: number, delay: number, ease: string, stagger: number, fill: string, once: boolean, target: string }|null}
 */
export function values( vocab, s ) {
	const d = vocab?.draw;
	if ( ! d || 'yes' !== ( s.nm_draw ?? '' ) ) return null;

	return {
		start: choice( s.nm_draw_start ?? '', d.starts ),
		dir: choice( s.nm_draw_dir ?? '', d.dirs ),
		duration: clamp( s.nm_draw_duration ?? '', d.duration.default, d.duration.min, d.duration.max ),
		delay: clamp( s.nm_draw_delay ?? '', 0, d.delay.min, d.delay.max ),
		ease: choice( s.nm_draw_ease ?? '', d.easings ),
		stagger: clamp( s.nm_draw_stagger ?? '', 0, d.stagger.min, d.stagger.max ),
		fill: choice( s.nm_draw_fill ?? '', d.fills ),
		// An unset switch is on (the control's default); an unchecked one stores ''.
		once: 'yes' === ( s.nm_draw_once ?? 'yes' ),
		target: 'string' === typeof s.nm_draw_target ? selector( s.nm_draw_target, d.target.max ) : '',
	};
}

/** The `data-nm-draw` value, or '' while the switch is off — Draw::value(). */
export function value( vocab, s ) {
	const v = values( vocab, s );
	if ( ! v ) return '';

	const parts = [
		'start: ' + v.start,
		'dir: ' + v.dir,
		'dur: ' + number( v.duration ),
		'delay: ' + number( v.delay ),
		'ease: ' + v.ease,
		'stagger: ' + number( v.stagger ),
		'fill: ' + v.fill,
		'once: ' + ( v.once ? '1' : '0' ),
	];

	if ( '' !== v.target ) parts.push( 'target: ' + toText( v.target ) );

	return join( parts );
}
