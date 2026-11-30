/**
 * Where the Motion panel opens from: Elementor's right-click menu (a
 * NovaMotion group after Elementor's clipboard group) and the keyboard.
 *
 * ⌥M opens and closes the panel; ⌥⇧C, ⌥⇧V and ⌥⇧⌫ copy, paste and remove
 * the selected elements' effects. From the editor or the canvas, never while
 * typing. (⌥, not ⌘⌥: ⌘⌥C opens Chrome's inspector.)
 *
 * Ported from ns-framework assets/src/js/motion-editor/index.js
 * (@62ac893): watchCanvasPointer(), onKey(), openFor(), contextMenu().
 */
import { __ } from '../lib/i18n.js';
import { selected } from './elementor.js';
import { effectsOf } from './effects.js';
import { clipboardApi as clip } from './copy-paste.js';
import { viewOf } from './registry.js';

let lastPointer = null;

/**
 * @typedef {Object} PanelHandle
 * @property {() => boolean}     isOpen
 * @property {( at?: Object, effect?: string ) => void} open
 * @property {() => void}        close
 * @property {() => Object|null} data   The panel's component.
 * @property {() => HTMLElement|null} root
 */

/** @type {PanelHandle|null} */
let panel = null;

const typing = ( t ) => t && ( t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test( t.tagName ) );

/**
 * Keys. A view registered with the panel hears the keys pressed inside the
 * panel first (Delete and the arrows in an editor of its own), caught here,
 * on the window and before anything else hears it, because Elementor's own
 * Delete would remove the whole element.
 */
function onKey( event ) {
	const root = panel?.root();
	const d = panel?.data();
	if ( ! event.altKey && root && d && root.contains( event.target ) && ! typing( event.target ) ) {
		const view = viewOf( d.view );
		if ( view?.keys && true === view.keys.call( d, event ) ) {
			event.stopPropagation();
			return;
		}
	}
	if ( ! event.altKey || event.metaKey || event.ctrlKey || typing( event.target ) ) return;
	const list = window.elementor?.selection?.getElements?.() || [];

	if ( ! event.shiftKey && 'KeyM' === event.code ) {
		event.preventDefault();
		if ( panel?.isOpen() ) panel.close();
		else panel?.open();
		return;
	}
	if ( ! event.shiftKey || ! list.length ) return;
	if ( 'KeyC' === event.code ) {
		event.preventDefault();
		clip.copy( list[ 0 ] );
	} else if ( 'KeyV' === event.code && clip.has() ) {
		event.preventDefault();
		clip.paste( list );
	} else if ( 'Backspace' === event.code || 'Delete' === event.code ) {
		event.preventDefault();
		clip.reset( list );
	}
}

/** Remember where the canvas was right-clicked, in this window's coordinates; hear keys there too. */
function watchCanvasPointer() {
	const iframe = document.getElementById( 'elementor-preview-iframe' );
	const doc = iframe?.contentDocument;
	if ( ! doc || doc.__novaMotionPanel ) return;
	doc.__novaMotionPanel = true;
	doc.addEventListener( 'contextmenu', ( event ) => {
		const r = iframe.getBoundingClientRect();
		lastPointer = { x: r.left + event.clientX, y: r.top + event.clientY };
	}, true );
	doc.addEventListener( 'keydown', onKey, true );
	// A Timeline was (re)built: the Sequence section reads its new map.
	doc.addEventListener( 'novamotion:timeline-built', () => {
		const d = panel?.data();
		if ( d ) d.rev++;
	} );
}

/**
 * Open the panel on the element right-clicked. Right-clicking does not select
 * in Elementor, so it is selected first: the panel shows what Elementor's own
 * panel shows, never a second idea of "the element".
 */
function openFor( view ) {
	const container = view?.getContainer?.();
	const current = selected();
	if ( container && ( ! current || current.id !== container.id ) ) {
		try {
			window.$e.run( 'document/elements/select', { container } );
		} catch ( e ) {}
	}
	panel?.open( lastPointer || undefined );
}

/** The NovaMotion group: after Elementor's clipboard group. */
function contextMenu( groups, view ) {
	const model = view && ( view.model || ( view.options && view.options.model ) );
	if ( ! clip.typeHasMotion( model ) ) return groups;

	const targets = () => clip.targets( view );
	const actions = [
		{
			name: 'novamotion_add',
			// Read each time the menu opens (Elementor calls a title function then).
			title: () => ( effectsOf( view.getContainer() ).length ? __( 'Edit motion effect', 'novamotion' ) : __( 'Add motion effect', 'novamotion' ) ),
			shortcut: '⌥M',
			callback: () => openFor( view ),
		},
		{ name: 'novamotion_copy', title: __( 'Copy effects', 'novamotion' ), shortcut: '⌥⇧C', isEnabled: () => effectsOf( view.getContainer() ).length > 0, callback: () => clip.copy( view.getContainer() ) },
		{ name: 'novamotion_paste', title: __( 'Paste effects', 'novamotion' ), shortcut: '⌥⇧V', isEnabled: () => clip.has() && targets().length > 0, callback: () => clip.paste( targets() ) },
		{ name: 'novamotion_remove', title: __( 'Remove effects', 'novamotion' ), shortcut: '⌥⇧⌫', isEnabled: () => targets().some( ( c ) => effectsOf( c ).length > 0 ), callback: () => clip.reset( targets() ) },
	];
	const at = groups.findIndex( ( g ) => 'clipboard' === g.name );
	groups.splice( at > -1 ? at + 1 : groups.length, 0, { name: 'novamotion', actions } );
	return groups;
}

/**
 * Hook the menu and the keys.
 *
 * @param {PanelHandle} handle
 */
export function startMenu( handle ) {
	panel = handle;
	window.elementor.hooks.addFilter( 'elements/widget/contextMenuGroups', contextMenu );
	window.elementor.hooks.addFilter( 'elements/container/contextMenuGroups', contextMenu );
	window.addEventListener( 'keydown', onKey, true );
	window.elementor.on( 'preview:loaded', watchCanvasPointer );
	watchCanvasPointer();
}
