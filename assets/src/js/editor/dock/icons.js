/**
 * The dock's icons. Most are the owner's drawings (built from
 * assets/src/dock-icons/ into icons-drawn.js by bin/build-motion-icons.py);
 * the few tools without one are the stroke icons below, sized by their box.
 *
 * Ported from ns-framework assets/dist/js/timeline-dock.js (@62ac893),
 * lines 70-140. Only the icons the free dock draws.
 */
import { DRAWN } from './icons-drawn.js';
import { el } from './util.js';

const STROKE = {
	minus: '<path d="M4 8h8"/>',
	plus: '<path d="M8 4v8M4 8h8"/>',
	down: '<path d="m4 6 4 4 4-4"/>',
	up: '<path d="m4 10 4-4 4 4"/>',
	close: '<path d="m4 4 8 8M12 4l-8 8"/>',
	play: '<path d="M5 3.5v9l7-4.5z"/>',
	dock: '<rect x="2.5" y="2.5" width="11" height="11" rx="2"/><path d="M2.5 9.5h11"/>',
	float: '<rect x="2.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M8.5 2.5h5v5"/>',
	ease: '<path d="M2.5 13.5C7 13.5 6 2.5 13.5 2.5"/><path d="M2.5 2.5v11h11" stroke-opacity=".35"/>',
};

// The dock's own names for the drawn icons.
const NAMED = { back: 'prev', next: 'next', loop: 'repeat', snap: 'snap', float: 'floating-panel' };

function drawn( name, size ) {
	const found = DRAWN[ NAMED[ name ] || name ];
	if ( ! found ) return '';
	return `<svg aria-hidden="true" width="${ size }" height="${ size }" viewBox="0 0 ${ found[ 0 ] } ${ found[ 0 ] }" fill="none">${ found[ 1 ] }</svg>`;
}

/**
 * An icon node.
 *
 * @param {string} name
 * @param {number} [size]
 * @return {HTMLElement}
 */
export function icon( name, size = 16 ) {
	const span = el( 'span', 'nm-dock__icon' );
	span.setAttribute( 'aria-hidden', 'true' );
	span.style.display = 'inline-flex';
	span.innerHTML = ( NAMED[ name ] && drawn( name, size ) )
		|| `<svg width="${ size }" height="${ size }" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${ STROKE[ name ] || '' }</svg>`;
	return span;
}

/** Play and pause: the owner's 32px discs, the glyph cut out of them. */
export function playIcon( playing ) {
	return drawn( playing ? 'pause' : 'play', 28 );
}
