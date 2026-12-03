/**
 * The Motion panel: floating (or docked) in the Elementor editor, opened
 * with ⌥M, from the right-click menu or from the summary in the NovaMotion
 * section.
 *
 * Alpine owns its state, mounted on the panel alone; the shell (shell.js)
 * owns where it sits. Every value it shows is read from the element's own
 * settings and every change goes through Elementor's settings command
 * (elementor.js), so the panel and the NovaMotion tabs are two views of one
 * set of settings.
 *
 * Views: the effects list, Add, Motion presets, an effect's editor (one for
 * every kind), a popover's controls (Stagger, a Scroll Effects row) and the
 * easing view — plus any view, section, row type or effect kind registered
 * with registry.js (NovaMotion Pro's).
 * Light or dark follows Elementor.
 *
 * Ported from ns-framework assets/src/js/motion-editor/index.js
 * (@62ac893), free views only: the Keyframes, Tracks and Clips views, the
 * Customize popovers, the curve editor and the device, media and icon rows
 * are NovaMotion Pro's, registered by it through the same registry.
 */
import Alpine from 'alpinejs';
import { __ } from '../lib/i18n.js';
import { icon } from './icons.js';
import { createShell } from './shell.js';
import { watchEditorTheme } from './theme.js';
import { controlsOf, dock, get, hasMotion, nameOf, replay, reveal, selected, timelineOf, write } from './elementor.js';
import { add, blockedBy, canAdd, effectsOf, hasMotionSet, remove, supports, toggle } from './effects.js';
import { groups, numberValue, rows } from './fields.js';
import { setFolded } from './summary.js';
import { clipboardApi } from './copy-paste.js';
import { teasers, proUrl } from './pro-teasers.js';
import { LISTBOX, listboxMixin } from './listbox.js';
import { PICKER, colorMixin } from './color.js';
import { TIP, tipMixin, watchTips } from './tooltip.js';
import { EASE_VIEW, easeMixin } from './views/ease.js';
import { allViews, addList, attach, emit, kindOf, presetList, routeFor, sectionsAt, sharedRows, viewOf } from './registry.js';
import { PRO_MARK, ROWS, SOON_MARK, btn, q, t } from './ui.js';

/**
 * The Alpine already in the editor's window, if another script brought one
 * (it then picks the panel up as it is added), else ours, started for it.
 */
const borrowed = !! window.Alpine;
const A = borrowed ? window.Alpine : Alpine;
if ( ! borrowed ) window.Alpine = A;

let shell = null;
let root = null;

/** Where the container's settings change: re-read, once per frame at most. */
let watched = null;
let watchedOff = null;

/** How long Elementor takes to draw an element again after a change, before an editor's notes read it. */
const REDRAW_MS = 450;

/** Text Effects show their pieces one after another: a 0.15s stagger, unless one is set. */
const splitStagger = ( c ) => ( 'yes' === get( c, 'nm_stagger' ) ? {} : { nm_stagger: 'yes', nm_stagger_duration: 0.15 } );

const env = {
	root: () => root,
	nextTick: ( fn ) => A.nextTick( fn ),
	selected,
};

// ── Templates ──────────────────────────────────────────────────────────────

const sections = ( where ) => sectionsAt( where ).map( ( s ) => s.template || '' ).join( '' );

function template() {
	const back = ( to, label ) => btn( 'back', label, `@click="${ to }"` );
	const close = btn( 'x', t( __( 'Close', 'novamotion' ) ), '@click="close()"' );
	const float = q( __( 'Float', 'novamotion' ) );
	const dockTo = q( __( 'Dock to the right', 'novamotion' ) );
	const add = t( __( 'Add effect', 'novamotion' ) );
	const presets = t( __( 'Motion presets', 'novamotion' ) );
	const backEffects = t( __( 'Back to the effects', 'novamotion' ) );

	return `
	<template x-if="view === 'list'"><div class="nm-panel__view">
		<div class="nm-panel__head">
			<span class="nm-panel__title"><b x-text="element || ${ q( __( 'Nothing selected', 'novamotion' ) ) }"></b></span>
			${ sections( 'head' ) }
			${ btn( 'panel', '', `:class="{ 'is-on': docked }" @click="toggleDock()" :aria-label="docked ? ${ float } : ${ dockTo }" :title="docked ? ${ float } : ${ dockTo }"` ) }
			${ close }
		</div>
		<div class="nm-panel__body">
			<template x-if="! ready"><div class="nm-panel__section"><div class="nm-panel__empty" x-text="element ? ${ q( __( 'This element has no motion settings', 'novamotion' ) ) } : ${ q( __( 'Select an element on the canvas', 'novamotion' ) ) }"></div></div></template>
			<template x-if="ready"><section class="nm-panel__section">
				<div class="nm-panel__section-head">
					<span class="nm-panel__section-title">${ t( __( 'Effects', 'novamotion' ) ) }</span>
					${ btn( 'presets', presets, '@click="go( \'presets\' )"' ) }
					${ btn( 'add', add, '@click="go( \'add\' )"' ) }
				</div>
				<template x-if="! effects.length"><div class="nm-panel__empty">
					<span>${ t( __( 'No effects yet', 'novamotion' ) ) }</span>
					<button type="button" class="nm-panel__primary" @click="go( 'add' )">${ icon( 'add', 14 ) }${ add }</button>
				</div></template>
				<template x-for="e in effects" :key="e.id">
					<div class="nm-panel__effect" :class="{ 'is-off': e.off }">
						<button type="button" class="nm-panel__item" @click="edit( e.id )" :title="e.name">
							<span class="nm-panel__item-icon" x-html="ico( e.icon )"></span><span class="nm-panel__item-name" x-text="e.name"></span>
						</button>
						<button type="button" class="nm-panel__btn nm-panel__eye" :aria-pressed="! e.off" :aria-label="( e.off ? ${ q( __( 'Show', 'novamotion' ) + ' ' ) } : ${ q( __( 'Hide', 'novamotion' ) + ' ' ) } ) + e.name" :title="( e.off ? ${ q( __( 'Show', 'novamotion' ) + ' ' ) } : ${ q( __( 'Hide', 'novamotion' ) + ' ' ) } ) + e.name" @click="toggleEffect( e.id )" x-html="ico( e.off ? 'hide' : 'visible' )"></button>
						<button type="button" class="nm-panel__btn nm-panel__remove" :aria-label="${ q( __( 'Remove', 'novamotion' ) + ' ' ) } + e.name" :title="${ q( __( 'Remove', 'novamotion' ) + ' ' ) } + e.name" @click="removeEffect( e.id )">${ icon( 'minus' ) }</button>
					</div>
				</template>
			</section></template>
			<template x-if="ready">${ '<div class="nm-panel__slot">' + sections( 'list' ) + '</div>' }</template>
			<template x-if="ready && sequence"><section class="nm-panel__section">
				<div class="nm-panel__section-head">
					<span class="nm-panel__section-title">${ t( __( 'Sequence', 'novamotion' ) ) }</span>
					<template x-if="hasDock">${ btn( 'clips', t( __( 'Open in the Timeline', 'novamotion' ) ), '@click="openTimeline()"' ) }</template>
				</div>
				<template x-if="! sequenceItems.length"><div class="nm-panel__note">${ t( __( 'Give the elements inside it an Appear effect: they play here in order.', 'novamotion' ) ) }</div></template>
				<template x-for="it in sequenceItems" :key="it.id">
					<button type="button" class="nm-panel__item nm-panel__seq" @click="selectElement( it.id )" :title="it.name">
						<span class="nm-panel__seq-dot"></span><span class="nm-panel__item-name" x-text="it.name"></span><span class="nm-panel__item-meta" x-text="it.span"></span>
					</button>
				</template>
			</section></template>
			<template x-if="ready"><section class="nm-panel__section nm-panel__section--tight nm-panel__shared">${ ROWS( 'sharedRows' ) }</section></template>
		</div>
		<template x-if="ready"><div class="nm-panel__foot">
			<button type="button" class="nm-panel__ghost" @click="preview()">${ icon( 'play', 14 ) }${ t( __( 'Preview', 'novamotion' ) ) }</button>
			<template x-if="hasDock"><button type="button" class="nm-panel__ghost" :disabled="! inTimeline" @click="openTimeline()">${ icon( 'clips', 14 ) }${ t( __( 'Timeline', 'novamotion' ) ) }</button></template>
			<span class="nm-panel__grow"></span>
			${ btn( 'copy', t( __( 'Copy effects', 'novamotion' ) ), ':disabled="! canCopy" @click="copy()"', 'nm-panel__copy' ) }
			${ btn( 'paste', t( __( 'Paste effects', 'novamotion' ) ), ':disabled="! canPaste" @click="paste()"', 'nm-panel__paste' ) }
		</div></template>
	</div></template>

	<template x-if="view === 'add' || view === 'presets'"><div class="nm-panel__view">
		<div class="nm-panel__head nm-panel__head--sub">
			${ back( 'go( \'list\' )', backEffects ) }
			<span class="nm-panel__title nm-panel__title--center" x-text="view === 'add' ? ${ q( __( 'Add effect', 'novamotion' ) ) } : ${ q( __( 'Motion presets', 'novamotion' ) ) }"></span>
			${ close }
		</div>
		<label class="nm-panel__search">${ icon( 'presets', 14 ) }<input type="search" x-model="query" placeholder="${ t( __( 'Search', 'novamotion' ) ) }" aria-label="${ t( __( 'Search', 'novamotion' ) ) }" @keydown.escape.stop="query ? query = '' : go( 'list' )"></label>
		<div class="nm-panel__body">
			<template x-for="g in ( view === 'add' ? addGroups : presetGroups )" :key="g.id">
				<div class="nm-panel__group">
					<template x-if="g.head"><div class="nm-panel__group-head" x-text="g.head"></div></template>
					<template x-for="it in g.items" :key="it.key">
						<div class="nm-panel__entry" :class="{ 'nm-panel__teaser': it.pro, 'is-open': it.pro && teaser === it.id }">
							<template x-if="! it.pro">
								<button type="button" class="nm-panel__pick" :disabled="it.disabled" :title="it.disabled ? it.why : it.label" @click="pick( it )">
									<span class="nm-panel__item-icon" x-html="ico( it.icon )"></span><span class="nm-panel__item-name" x-text="it.label"></span>
								</button>
							</template>
							<template x-if="it.pro">
								<button type="button" class="nm-panel__pick nm-panel__pick--pro" aria-disabled="true" :aria-expanded="teaser === it.id" @click="teaser = teaser === it.id ? '' : it.id">
									<span class="nm-panel__item-icon" x-html="ico( it.icon )"></span><span class="nm-panel__item-name" x-text="it.label"></span>
									<template x-if="! it.soon">${ PRO_MARK() }</template><template x-if="it.soon">${ SOON_MARK() }</template>
								</button>
							</template>
							<template x-if="it.pro && teaser === it.id"><div class="nm-panel__teaser-body">
								<p x-text="it.summary"></p>
								<a class="nm-panel__teaser-link" :href="proUrl" target="_blank" rel="noopener noreferrer">${ t( __( 'Get Pro', 'novamotion' ) ) }</a>
							</div></template>
						</div>
					</template>
				</div>
			</template>
			<template x-if="! ( view === 'add' ? addGroups : presetGroups ).length"><div class="nm-panel__section"><div class="nm-panel__empty">${ t( __( 'Nothing matches', 'novamotion' ) ) }</div></div></template>
		</div>
	</div></template>

	<template x-if="view === 'edit'"><div class="nm-panel__view">
		<div class="nm-panel__head nm-panel__head--sub">
			${ back( 'go( \'list\' )', backEffects ) }
			<span class="nm-panel__title nm-panel__title--center" x-text="editName"></span>
			<template x-if="editPlayable">${ btn( 'play', t( __( 'Play this effect', 'novamotion' ) ), '@click="preview()"' ) }</template>
			${ close }
		</div>
		<div class="nm-panel__body">
			<template x-for="( g, i ) in editGroups" :key="g.head">
				<section class="nm-panel__group nm-panel__group--fields">
					<template x-if="g.head"><div class="nm-panel__group-head" x-text="g.head"></div></template>
					${ ROWS( 'g.rows' ) }
					<template x-for="n in ( i === editGroups.length - 1 ? editNotes : [] )" :key="n"><div class="nm-panel__note" role="status" x-text="n"></div></template>
				</section>
			</template>
		</div>
	</div></template>

	<template x-if="view === 'pop'"><div class="nm-panel__view">
		<div class="nm-panel__head nm-panel__head--sub">
			${ back( 'go( \'edit\' )', t( __( 'Back', 'novamotion' ) ) ) }
			<span class="nm-panel__title nm-panel__title--center" x-text="popLabel"></span>
			${ close }
		</div>
		<div class="nm-panel__body"><section class="nm-panel__group nm-panel__group--fields">${ ROWS( 'popRows' ) }</section></div>
		<div class="nm-panel__foot">
			<button type="button" class="nm-panel__ghost" @click="resetPop( { name: pop } ); go( 'edit' )">${ t( __( 'Reset', 'novamotion' ) ) }</button>
			<span class="nm-panel__grow"></span>
			<template x-if="editPlayable"><button type="button" class="nm-panel__ghost" @click="preview()">${ icon( 'play', 14 ) }${ t( __( 'Preview', 'novamotion' ) ) }</button></template>
		</div>
	</div></template>

	${ EASE_VIEW( { back, close } ) }

	${ allViews().map( ( [ id, def ] ) => `<template x-if="view === ${ q( id ) }"><div class="nm-panel__view" data-nm-view="${ t( id ) }">${ def.template || '' }</div></template>` ).join( '\n' ) }

	${ TIP }
	${ LISTBOX() }
	${ PICKER() }
	${ sections( 'drawer' ) }`;
}

// ── The component ─────────────────────────────────────────────────────────

function component() {
	return {
		view: 'list',
		element: '',
		elementId: '',
		ready: false,
		docked: false,
		rev: 0,
		query: '',
		editing: null,
		pop: null,
		showTimer: 0,
		notesTimer: 0,
		teaser: '',

		init() {
			this.docked = shell.docked;
			this.refresh();
		},

		// The element and when it changes.
		refresh() {
			const c = selected();
			const changed = ( c ? c.id : '' ) !== this.elementId;
			this.elementId = c ? c.id : '';
			this.element = nameOf( c );
			this.ready = !! c && hasMotion( c );
			this.watch( c );
			// Another element: a sub-view (Stagger, Easing) was the last one's;
			// go back to the same effect's editor, or to the list when this
			// element does not have it. A registered view decides for itself.
			const has = this.editing && c && effectsOf( c ).some( ( e ) => e.id === this.editing );
			const own = viewOf( this.view );
			if ( own ) {
				const next = own.onSelect ? own.onSelect.call( this, c, changed, this.view ) : ( changed ? '' : this.view );
				this.view = next || ( has ? 'edit' : 'list' );
			} else if ( 'ease' === this.view && this.easeOwner ) {
				if ( changed ) this.view = 'list';
			} else {
				if ( changed && [ 'pop', 'ease' ].includes( this.view ) ) this.view = has ? 'edit' : 'list';
				if ( [ 'edit', 'pop', 'ease' ].includes( this.view ) && ! has ) this.view = 'list';
			}
			if ( ! this.ready && 'list' !== this.view ) this.view = 'list';
			this.rev++;
			emit( 'select', c, changed );
		},
		watch( c ) {
			const model = c && c.settings;
			if ( model === watched ) return;
			if ( watched && watchedOff ) watched.off( 'change', watchedOff );
			watched = model || null;
			if ( ! model || ! model.on ) return;
			let queued = false;
			watchedOff = () => {
				if ( queued ) return;
				queued = true;
				window.requestAnimationFrame( () => {
					queued = false;
					this.rev++;
					const now = selected();
					this.element = nameOf( now );
					allViews().forEach( ( [ , def ] ) => def.onChange?.call( this, now ) );
					// An editor's notes read the canvas, which Elementor draws again a moment later.
					if ( 'edit' === this.view && kindOf( this.editing )?.notes ) {
						clearTimeout( this.notesTimer );
						this.notesTimer = window.setTimeout( () => this.rev++, REDRAW_MS );
					}
					emit( 'change', now );
				} );
			};
			model.on( 'change', watchedOff );
		},

		// Views.
		go( view ) {
			this.view = view;
			this.query = '';
			this.teaser = '';
			// Not $nextTick / $root: open() calls this from outside Alpine.
			A.nextTick( () => root?.querySelector( '.nm-panel__search input, .nm-panel__body button, .nm-panel__body select' )?.focus?.() );
		},
		close() {
			shell.close();
		},
		ico( name ) {
			return icon( name );
		},
		txt( text ) {
			return t( text );
		},

		// The list.
		get effects() {
			this.rev; // eslint-disable-line no-unused-expressions
			return this.ready ? effectsOf( selected() ) : [];
		},
		get sequence() {
			this.rev; // eslint-disable-line no-unused-expressions
			return this.ready && 'timeline' === get( selected(), 'nm_type' );
		},
		get inTimeline() {
			this.rev; // eslint-disable-line no-unused-expressions
			return this.ready && !! timelineOf( selected() );
		},
		/** Whether the Timeline dock is there to open (Q-021). */
		get hasDock() {
			this.rev; // eslint-disable-line no-unused-expressions
			return !! dock()?.open;
		},
		/**
		 * What the Timeline plays, in order: the engine's own map of it (the
		 * one the dock draws), each element with when it plays.
		 */
		get sequenceItems() {
			this.rev; // eslint-disable-line no-unused-expressions
			const c = selected();
			if ( ! this.sequence || ! c ) return [];
			const doc = document.getElementById( 'elementor-preview-iframe' )?.contentDocument;
			const map = doc?.querySelector( '.elementor-element-' + c.id )?._nmTimelineMap;
			if ( ! map || ! Array.isArray( map.rows ) ) return [];
			const fmt = ( n ) => String( Math.round( n * 100 ) / 100 );
			// A child with only an SVG Draw has no In: its Draw is its span.
			return map.rows.filter( ( r ) => r.el?.dataset?.id && ( Array.isArray( r.in ) || Array.isArray( r.draw ) ) ).map( ( r ) => {
				const spans = [ r.in, r.draw, r.out ].filter( Array.isArray );
				const start = Math.min( ...spans.map( ( x ) => x[ 0 ] ) );
				const end = Math.max( ...spans.map( ( x ) => x[ 1 ] ) );
				const child = window.elementor?.getContainer?.( r.el.dataset.id );
				return { id: r.el.dataset.id, name: nameOf( child ) || r.el.dataset.id, span: fmt( start ) + '–' + fmt( end ) + 's' };
			} );
		},
		selectElement( id ) {
			const container = window.elementor?.getContainer?.( id );
			if ( container ) window.$e.run( 'document/elements/select', { container } );
		},
		get repeatMode() {
			this.rev; // eslint-disable-line no-unused-expressions
			const c = selected();
			const repeat = Number( get( c, 'nm_timeline_repeat' ) || 0 );
			if ( ! repeat ) return 'off';
			return 'yes' === get( c, 'nm_timeline_yoyo' ) ? 'alternate' : 'loop';
		},
		setRepeat( mode ) {
			write( selected(), {
				nm_timeline_repeat: 'off' === mode ? 0 : -1,
				nm_timeline_yoyo: 'alternate' === mode ? 'yes' : '',
			} );
		},
		/** Under the effects: Turn off on mobile, Live Preview, and what extensions add. */
		get sharedRows() {
			this.rev; // eslint-disable-line no-unused-expressions
			return rows( selected(), sharedRows() );
		},
		edit( id ) {
			this.editing = id;
			this.go( 'edit' );
		},
		toggleEffect( id ) {
			toggle( selected(), id );
		},
		removeEffect( id ) {
			remove( selected(), id );
			if ( this.editing === id ) this.view = 'list';
		},

		// Add and presets.
		get addGroups() {
			this.rev; // eslint-disable-line no-unused-expressions
			const c = selected();
			const query = this.query.trim().toLowerCase();
			const groups = addList().map( ( g ) => ( {
				id: g.id,
				head: g.head,
				items: g.items.filter( ( e ) => supports( c, e.kind ) ).map( ( e, i ) => {
					const kind = kindOf( e.kind );
					const has = effectsOf( c ).some( ( x ) => x.id === e.kind && ! x.off );
					const clash = blockedBy( c, e.kind, e );
					// An Appear can be swapped for another while one is on.
					const allowed = ! clash && ( canAdd( c, e.kind ) || ( has && 'appear' === e.kind ) );
					return {
						key: g.id + i,
						entry: e,
						label: e.label || kind.label,
						icon: e.icon || kind.icon( c ),
						disabled: ! allowed,
						why: clash || ( has ? __( 'Already added', 'novamotion' ) : ( kind.needsText || '' ) ),
					};
				} ).filter( ( it ) => ! query || it.label.toLowerCase().includes( query ) ),
			} ) );
			// NovaMotion Pro's features, dimmed, in their own category (the end of it);
			// the ones with no category of their own are at the top.
			const known = groups.map( ( g ) => g.id );
			const top = { id: '_top', head: '', items: [] };
			teasers( this.query ).forEach( ( p ) => {
				const into = known.includes( p.group ) ? groups[ known.indexOf( p.group ) ] : top;
				into.items.push( Object.assign( { key: 'pro:' + p.id, pro: true, disabled: false }, p ) );
			} );
			return [ top ].concat( groups ).filter( ( g ) => g.items.length );
		},
		get presetGroups() {
			const query = this.query.trim().toLowerCase();
			return presetList().map( ( g ) => ( {
				id: g.id,
				head: g.head,
				items: g.items.filter( ( p ) => ! query || p.label.toLowerCase().includes( query ) ).map( ( p, i ) => Object.assign( { key: g.id + i, disabled: false }, p ) ),
			} ) ).filter( ( g ) => g.items.length );
		},
		get proUrl() {
			return proUrl();
		},
		pick( it ) {
			const c = selected();
			if ( it.entry ) {
				const values = 'function' === typeof it.entry.values ? it.entry.values( c ) : ( it.entry.values || {} );
				const extra = 'split' === values.nm_type ? splitStagger( c ) : {};
				add( c, Object.assign( {}, it.entry, { values: Object.assign( {}, values, extra ) } ) );
				this.edit( it.entry.kind );
			} else if ( it.values ) {
				write( c, 'function' === typeof it.values ? it.values( c ) : it.values );
				this.go( 'list' );
			}
		},

		// An effect's editor.
		get editName() {
			this.rev; // eslint-disable-line no-unused-expressions
			const e = effectsOf( selected() ).find( ( x ) => x.id === this.editing );
			return e ? e.name : '';
		},
		get editPlayable() {
			return !! ( this.editing && kindOf( this.editing )?.playable );
		},
		get editGroups() {
			this.rev; // eslint-disable-line no-unused-expressions
			const kind = kindOf( this.editing );
			return kind ? groups( selected(), kind.groups ) : [];
		},
		/** What the effect says under its last group (registry.js `notes`). */
		get editNotes() {
			this.rev; // eslint-disable-line no-unused-expressions
			const kind = kindOf( this.editing );
			const c = selected();
			return kind?.notes && c ? ( kind.notes( c ) || [] ).map( String ) : [];
		},
		set( r, value ) {
			const c = selected();
			const route = routeFor( r.name );
			if ( route ) {
				route.def.set?.( c, r.name, value );
				return;
			}
			if ( '@textfx' === r.name ) {
				write( c, '' === value ? { nm_type: 'reveal' } : Object.assign( { nm_type: 'split', nm_split_by: value }, splitStagger( c ) ) );
				return;
			}
			write( c, { [ r.name ]: value } );
			this.showEdit();
		},
		setNumber( r, text ) {
			const v = numberValue( r, text );
			if ( undefined === v ) {
				this.rev++;
				return;
			}
			const route = routeFor( r.name );
			if ( route ) {
				( route.def.setNumber || route.def.set )?.( selected(), r.name, v );
				return;
			}
			write( selected(), { [ r.name ]: v } );
			this.showEdit();
		},
		nudge( r, dir, event ) {
			const step = 'any' === r.step || ! r.step ? ( Math.abs( Number( r.number ) || 0 ) < 2 ? 0.1 : 1 ) : Number( r.step );
			const next = Math.round( ( ( Number( r.number ) || 0 ) + dir * step * ( event.shiftKey ? 10 : 1 ) ) * 1000 ) / 1000;
			this.setNumber( r, String( next ) );
		},
		/** While a track is dragged its number follows; the setting is written on release. */
		follow( range ) {
			const input = range.closest( '.nm-panel__ctl' )?.querySelector( 'input[type="text"]' );
			if ( input ) input.value = range.value;
		},
		inPanel( name ) {
			reveal( selected(), name, () => setFolded( false ) );
		},

		// A popover's controls (Stagger).
		openPop( r ) {
			if ( ! r.on ) write( selected(), { [ r.name ]: 'yes' } );
			this.pop = r.name;
			this.go( 'pop' );
		},
		resetPop( r ) {
			const c = selected();
			const controls = controlsOf( c );
			const row = rows( c, [ r.name ] )[ 0 ];
			const names = row && row.children ? row.children : [];
			const values = { [ r.name ]: '' };
			names.forEach( ( n ) => {
				if ( controls[ n ] && undefined !== controls[ n ].default ) values[ n ] = JSON.parse( JSON.stringify( controls[ n ].default ) );
			} );
			write( c, values );
		},
		get popLabel() {
			this.rev; // eslint-disable-line no-unused-expressions
			return rows( selected(), [ this.pop ] )[ 0 ]?.label || '';
		},
		get popRows() {
			this.rev; // eslint-disable-line no-unused-expressions
			const row = rows( selected(), [ this.pop ] )[ 0 ];
			return row && row.children ? rows( selected(), row.children ) : [];
		},

		// Footer.
		preview() {
			replay( selected() );
		},
		/**
		 * After an edit, show it: a Timeline's child plays from its start (the
		 * dock holds the Timeline still, so a re-render alone shows nothing);
		 * anything else replays as Elementor re-renders it anyway.
		 */
		showEdit() {
			if ( ! this.editPlayable ) return;
			const c = selected();
			if ( ! c || ! timelineOf( c ) ) return;
			// Cue first: the canvas rebuilds the Timeline at the dock's
			// playhead, so with the playhead already at this element's start
			// the rebuild shows its first pose, not its last (no flash of the
			// end before it plays).
			const d = dock();
			if ( ! d?.cueRow?.( c.id ) ) {
				clearTimeout( this.showTimer );
				this.showTimer = window.setTimeout( () => replay( c ), 450 );
				return;
			}
			// The canvas rebuilds the Timeline twice for one edit: at once,
			// then after Elementor re-renders the element (its view's
			// `render`). Play after that second one, so the preview never
			// jumps when a rebuild lands mid-play.
			const view = c.view;
			let armed = false;
			const arm = () => {
				if ( armed ) return;
				armed = true;
				view?.off?.( 'render', arm );
				d.cueRow( c.id, true );
			};
			view?.once?.( 'render', arm );
			clearTimeout( this.showTimer );
			this.showTimer = window.setTimeout( arm, 1200 );
		},
		openTimeline() {
			const host = timelineOf( selected() );
			if ( ! host ) return;
			if ( host !== selected() ) window.$e.run( 'document/elements/select', { container: host } );
			dock()?.open?.();
		},
		get canCopy() {
			this.rev; // eslint-disable-line no-unused-expressions
			return hasMotionSet( selected() );
		},
		get canPaste() {
			this.rev; // eslint-disable-line no-unused-expressions
			return clipboardApi.has();
		},
		copy() {
			clipboardApi.copy( selected() );
			this.rev++;
		},
		paste() {
			clipboardApi.paste( [ selected() ] );
		},

		// Header.
		toggleDock() {
			shell.toggleDock();
			this.docked = shell.docked;
		},
	};
}

/**
 * The panel's component: its own state and methods, the listbox's, the
 * colour picker's, the tip's and the easing view's, then each registered
 * view's and section's `data()` (getters kept as getters).
 */
function panelData() {
	const data = component();
	const mixins = [ listboxMixin( env ), colorMixin( env ), tipMixin(), easeMixin( env ) ]
		.concat( allViews().map( ( [ , def ] ) => def.data?.() ) )
		.concat( [ 'head', 'list', 'ease', 'drawer' ].flatMap( ( w ) => sectionsAt( w ).map( ( s ) => s.data?.() ) ) );
	const inits = [ data.init ];
	mixins.filter( Boolean ).forEach( ( m ) => {
		const descriptors = Object.getOwnPropertyDescriptors( m );
		// An extension's own init() runs after the panel's, never instead of it.
		if ( 'function' === typeof descriptors.init?.value ) inits.push( descriptors.init.value );
		delete descriptors.init;
		Object.defineProperties( data, descriptors );
	} );
	data.init = function () {
		inits.forEach( ( fn ) => fn.call( this ) );
	};
	return data;
}

/** The panel's component, from outside Alpine. */
export const data = () => ( root && root._x_dataStack ? A.$data( root ) : null );

function markup() {
	root.innerHTML = template();
	// Floating, the bottom edge resizes: the grip says so.
	const grip = document.createElement( 'span' );
	grip.className = 'nm-panel__grip';
	grip.setAttribute( 'aria-hidden', 'true' );
	grip.innerHTML = icon( 'three-dots' );
	root.appendChild( grip );
}

/**
 * Make the panel's markup again: a view, section or row type arrived after
 * it was built (registry.js). Its state starts over; the shell's resize
 * handles stay.
 */
function rebuild() {
	if ( ! root ) return;
	const keep = [ ...root.children ].filter( ( el ) => el.matches( '.nm-panel__resize' ) );
	A.destroyTree( root );
	A.mutateDom( () => {
		markup();
		keep.forEach( ( el ) => root.appendChild( el ) );
	} );
	delete root._x_dataStack;
	A.initTree( root );
}

export function build() {
	A.data( 'novaMotionPanel', panelData );

	root = document.createElement( 'section' );
	root.className = 'nm-panel';
	root.hidden = true;
	root.setAttribute( 'role', 'dialog' );
	root.setAttribute( 'aria-label', __( 'NovaMotion', 'novamotion' ) );
	root.setAttribute( 'x-data', 'novaMotionPanel' );
	markup();
	document.body.appendChild( root );

	// The listbox and the picker close on a press outside them, on scroll,
	// resize, or a click into the canvas (the window loses focus to the iframe).
	const closeMenu = ( event ) => {
		const d = data();
		const target = event?.target?.closest ? event.target : null;
		if ( d?.picker?.open && ! target?.closest( '.nm-panel__picker' ) && target?.closest( '.nm-panel__swatch' ) !== d.picker.anchor ) d.closeColor( false );
		if ( ! d?.sel?.open ) return;
		if ( target && ( target.closest( '.nm-panel__menu' ) || target.closest( '.nm-panel__select' ) === d.sel.anchor ) ) return;
		d.closeSelect( false );
	};
	document.addEventListener( 'pointerdown', closeMenu, true );
	root.addEventListener( 'scroll', ( event ) => {
		if ( ! event.target.closest?.( '.nm-panel__menu, .nm-panel__picker' ) ) closeMenu();
	}, true );
	window.addEventListener( 'resize', () => closeMenu() );
	window.addEventListener( 'blur', () => closeMenu() );

	watchTips( root, data, env.nextTick );

	shell = createShell( root, {
		// The Motion panel is motion mode: the Timeline dock comes and goes with it.
		onOpen: ( on ) => {
			dock()?.motionMode?.( on );
			emit( on ? 'open' : 'close' );
		},
		onDock: ( docked ) => {
			const d = data();
			if ( d ) d.docked = docked;
		},
	} );
	watchEditorTheme( ( theme ) => root.setAttribute( 'data-theme', theme ) );

	if ( ! borrowed ) A.start();
	else if ( ! root._x_dataStack ) A.initTree( root );

	window.$e?.commands?.on?.( 'run:after', ( component, command ) => {
		if ( /^document\/elements\/(select|deselect|toggle-selection|empty-selection|delete)/.test( command ) ) data()?.refresh();
	} );

	attach( {
		open,
		close: () => shell.close(),
		refresh: () => data()?.refresh(),
		go: ( id ) => {
			const d = data();
			if ( d && ( 'list' === id || viewOf( id ) ) ) d.go( id );
		},
		touch: () => {
			const d = data();
			if ( d ) d.rev++;
		},
		rebuild,
	} );
}

/** Open the panel: next to the point given, else where it was; on an effect, when named. */
export function open( at, effect ) {
	if ( ! shell ) return;
	shell.open( at );
	const d = data();
	if ( ! d ) return;
	d.refresh();
	// From the right-click menu: the element's effects. From ⌥M: where it was.
	if ( effect ) d.edit( effect );
	else if ( at ) d.go( 'list' );
}

/** What menu.js needs of the panel. */
export const handle = {
	isOpen: () => !! shell?.isOpen,
	open,
	close: () => shell?.close(),
	data,
	root: () => root,
};
