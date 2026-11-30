/**
 * The dock's right-click menu and the popover the easing picker shares.
 *
 * Free items: play the element, and (on an In bar) pick its easing.
 * NovaMotion Pro and the editing tools add theirs with `registerMenu`
 * (registry.js).
 *
 * Ported from ns-framework assets/dist/js/timeline-dock.js (@62ac893),
 * lines 5977-6060 (menuAt, closeMenu) and 6242-6340 (openMenu), the free
 * items only: copy / paste / delete a part, Add Out / Loop, arrange,
 * clips and keyframes are NovaMotion Pro's or Q-021b's.
 */
import { __ } from '../../lib/i18n.js';
import { playFrom, tick } from './clock.js';
import { nameOf } from './glue.js';
import { icon } from './icons.js';
import { menuList, partOf } from './registry.js';
import { hooks, ui } from './state.js';
import { el } from './util.js';
import { openEasing } from './ease.js';

let menu = null;

export const currentMenu = () => menu;

export function closeMenu() {
	if ( ! menu ) return;
	menu.remove();
	menu = null;
	document.removeEventListener( 'pointerdown', outside, true );
	window.removeEventListener( 'blur', closeMenu );
	window.removeEventListener( 'resize', closeMenu );
}

hooks.closeMenu = closeMenu;

function outside( event ) {
	if ( menu && ! menu.contains( event.target ) ) closeMenu();
}

/**
 * Show a node as the dock's one open menu or popover: closes the last one,
 * closes on a press outside, a blur, a resize and Escape.
 *
 * @param {HTMLElement} node
 * @param {(w: number, h: number) => { left: number, top: number, origin?: string }} where Where it goes, given its size.
 */
export function showPopover( node, where ) {
	closeMenu();
	menu = node;
	menu.setAttribute( 'data-theme', ui.root.getAttribute( 'data-theme' ) || 'dark' );
	document.body.appendChild( menu );

	const place = where( menu.offsetWidth, menu.offsetHeight );
	menu.style.left = Math.max( 8, place.left ) + 'px';
	menu.style.top = place.top + 'px';
	if ( place.origin ) menu.style.transformOrigin = place.origin;

	menu.addEventListener( 'keydown', ( event ) => {
		if ( 'Escape' === event.key ) {
			event.stopPropagation();
			closeMenu();
			ui.root.focus( { preventScroll: true } );
		}
	} );

	document.addEventListener( 'pointerdown', outside, true );
	window.addEventListener( 'blur', closeMenu );
	window.addEventListener( 'resize', closeMenu );
}

/**
 * A context menu at the pointer: `title`, then the items. An item is
 * { label, icon, keys, action, danger, disabled, title } or 'sep'.
 *
 * @param {number}   clientX
 * @param {number}   clientY
 * @param {string}   title
 * @param {Array}    items
 */
export function menuAt( clientX, clientY, title, items ) {
	const node = el( 'div', 'nm-dock-menu', { role: 'menu', 'aria-label': title } );
	node.appendChild( el( 'div', 'nm-dock-menu__title', { text: title } ) );

	items.forEach( ( item ) => {
		if ( 'sep' === item ) {
			node.appendChild( el( 'div', 'nm-dock-menu__sep', { role: 'separator' } ) );
			return;
		}
		const b = el( 'button', 'nm-dock-menu__item' + ( item.danger ? ' nm-dock-menu__item--danger' : '' ), { type: 'button', role: 'menuitem' } );
		const ic = 'string' === typeof item.icon ? icon( item.icon, 16 ) : item.icon;
		if ( ic ) {
			ic.className = 'nm-dock-menu__icon';
			b.appendChild( ic );
		}
		b.appendChild( el( 'span', 'nm-dock-menu__label', { text: item.label } ) );
		if ( item.keys ) b.appendChild( el( 'span', 'nm-dock-menu__keys', { text: item.keys } ) );
		if ( item.disabled ) b.disabled = true;
		if ( item.title ) b.title = item.title;
		b.addEventListener( 'click', () => {
			closeMenu();
			item.action();
		} );
		node.appendChild( b );
	} );

	node.addEventListener( 'keydown', ( event ) => {
		const list = Array.from( node.querySelectorAll( '.nm-dock-menu__item' ) ).filter( ( b ) => ! b.disabled );
		const index = list.indexOf( document.activeElement );
		if ( 'ArrowDown' === event.key || 'ArrowUp' === event.key ) {
			event.preventDefault();
			const next = 'ArrowDown' === event.key ? index + 1 : index - 1;
			list[ ( next + list.length ) % list.length ]?.focus();
		}
	} );

	// Inside the window, and opening upwards near the bottom edge.
	showPopover( node, ( w, h ) => {
		const top = clientY + h > window.innerHeight - 8 ? Math.max( 8, clientY - h ) : clientY;
		return { left: Math.min( clientX, window.innerWidth - w - 8 ), top, origin: top < clientY ? 'bottom left' : '' };
	} );

	node.querySelector( '.nm-dock-menu__item:not([disabled])' )?.focus( { preventScroll: true } );
}

/** The part of a row a menu is about, as a name. */
const partName = ( part ) => {
	if ( 'loop' === part ) return __( 'Then Loop', 'novamotion' );
	if ( 'in' === part ) return __( 'Animation In', 'novamotion' );
	return partOf( part )?.label || '';
};

/**
 * The menu of a row (or of one of its bars).
 *
 * @param {number}      clientX
 * @param {number}      clientY
 * @param {Object}      entry   { line, row, container }
 * @param {string|null} part    The bar's name: 'in', 'loop', or a registered part's.
 * @param {Object}      [extra] Whatever the bar's own handler passes on.
 */
export function openMenu( clientX, clientY, entry, part, extra = {} ) {
	const items = [
		{
			icon: 'play',
			label: __( 'Play this element', 'novamotion' ),
			action: () => {
				playFrom( entry.container.id );
				tick();
			},
		},
	];
	if ( 'in' === part ) {
		items.push( { icon: 'ease', label: __( 'Easing…', 'novamotion' ), action: () => openEasing( clientX, clientY, entry, 'in' ) } );
	}

	menuList().forEach( ( provide ) => {
		let more = [];
		try {
			more = provide( entry, part, extra ) || [];
		} catch ( e ) {
			more = [];
		}
		if ( more.length ) items.push( 'sep', ...more );
	} );

	menuAt( clientX, clientY, nameOf( entry.container ) + ( partName( part ) ? ' · ' + partName( part ) : '' ), items );
}
