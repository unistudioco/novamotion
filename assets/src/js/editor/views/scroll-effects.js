/**
 * Scroll Effects in the Motion panel: an effect kind of the Add list (Scroll
 * group, beside Sticky and Scroll Speed), and the view it opens: the six rows
 * (Vertical, Horizontal, Transparency, Blur, Rotate, Scale) of the Scroll tab.
 *
 * Adding it from the list switches the master key on (`nm_scroll_fx`) and opens
 * the view; it is a row of the Effects list like any other (the eye, remove),
 * named for the rows that are on.
 *
 * Each row is a line with a switch; one that is on reads as a summary
 * ("Vertical · Up · speed 4 · 0–100%") and opens its direction, speed and
 * range. Switching a row writes its stored keys (`nm_sfx_{row}`) and turns the
 * master `nm_scroll_fx` on; the master stays on when the last row goes off —
 * the effect is in the list until it is removed there.
 * Below the rows, one "Scroll Keyframes" entry with a Pro badge (D-42): a
 * short line and a link, shown only while the config lists it
 * (`pro.teasers`, which NovaMotion Pro empties).
 *
 * The rows, their directions and the settings a row owns come from the same
 * tables PHP prints (Vocabulary::export(): `scrollFxRows`) and the Scroll Effects
 * controls themselves, so the panel cannot offer what the controls do not.
 *
 * Registered through the panel's own extension points (registry.js
 * registerEffectKind and registerView), like an extension's.
 */
import { __, sprintf } from '../../lib/i18n.js';
import { controlsOf, optionLabel, selected, write } from '../elementor.js';
import { rows } from '../fields.js';
import { registerEffectKind, registerView } from '../registry.js';
import { ROWS, btn, t } from '../ui.js';
import { teasers, proUrl } from '../pro-teasers.js';
import { displaySettings } from '../../attributes/settings.js';
import { rows as activeRows } from '../../attributes/scroll-effects.js';

export const VIEW = 'scrollfx';

const vocab = () => window.novaMotion?.config?.vocab || null;

/** The short name of a row, for the summary line. */
function shortName( id ) {
	const names = {
		y: __( 'Vertical', 'novamotion' ),
		x: __( 'Horizontal', 'novamotion' ),
		fade: __( 'Transparency', 'novamotion' ),
		blur: __( 'Blur', 'novamotion' ),
		rot: __( 'Rotate', 'novamotion' ),
		scale: __( 'Scale', 'novamotion' ),
	};
	return names[ id ] || id;
}

/**
 * One line for a row that is on: "Vertical · Up · speed 4 · 0–100%".
 *
 * @param {Object} c   The element's container.
 * @param {string} id  Row id.
 * @param {{ dir: string, speed: string, from: number, to: number }} r The cleaned row.
 */
export function summaryOf( c, id, r ) {
	const level = 'fade' === id || 'blur' === id;
	/* translators: %s: how strong a Scroll Effect is, 0 to 10, e.g. "speed 4". */
	const speed = level ? sprintf( __( 'level %s', 'novamotion' ), r.speed ) : sprintf( __( 'speed %s', 'novamotion' ), r.speed );
	return [ shortName( id ), optionLabel( c, 'nm_sfx_' + id + '_dir', r.dir ) || r.dir, speed, r.from + '–' + r.to + '%' ].join( ' · ' );
}

/**
 * The effect's name in the Effects list: "Scroll Effects", then the rows that
 * are on ("Scroll Effects · Vertical, Blur"), read as if the master were on
 * so that a hidden effect (the eye) keeps its name.
 */
function effectName( c ) {
	const v = vocab();
	// Read as if the master were on: the rows' conditions need it, and a hidden effect keeps its name.
	const s = c && v ? displaySettings( c, { nm_scroll_fx: 'yes' } ) : null;
	const label = __( 'Scroll Effects', 'novamotion' );
	if ( ! s ) return label;
	const on = Object.keys( activeRows( v, s ) );
	return on.length ? label + ' · ' + on.map( shortName ).join( ', ' ) : label;
}

/** The six rows for an element: id, label, on, summary, and the rows of its editor. */
function rowsOf( c ) {
	const v = vocab();
	const s = c && v ? displaySettings( c ) : null;
	if ( ! s || ! v.scrollFxRows ) return [];
	const on = activeRows( v, s );
	const controls = controlsOf( c );
	return Object.keys( v.scrollFxRows ).filter( ( id ) => controls[ 'nm_sfx_' + id ] ).map( ( id ) => {
		const key = 'nm_sfx_' + id;
		const label = controls[ key ].label || shortName( id );
		return {
			id,
			key,
			label,
			on: !! on[ id ],
			text: on[ id ] ? summaryOf( c, id, on[ id ] ) : label,
			rows: on[ id ] ? rows( c, [ key + '_dir', key + '_speed', key + '_from', key + '_to' ] ) : [],
		};
	} );
}

/** What the view and the list entry share. */
function data() {
	return {
		sfxOpen: '',

		get sfxRows() {
			this.rev; // eslint-disable-line no-unused-expressions
			return rowsOf( selected() );
		},
		get sfxShared() {
			this.rev; // eslint-disable-line no-unused-expressions
			return this.sfxRows.some( ( r ) => r.on ) ? rows( selected(), [ 'nm_sfx_relative' ] ) : [];
		},
		get sfxTeaser() {
			return teasers( '', VIEW ).find( ( p ) => 'scrollkeyframes' === p.id ) || null;
		},
		get sfxProUrl() {
			return proUrl();
		},

		/** Switch a row on or off: its key; on also turns the master on. */
		sfxToggle( row ) {
			const c = selected();
			if ( ! c ) return;
			if ( row.on ) {
				if ( this.sfxOpen === row.id ) this.sfxOpen = '';
				write( c, { [ row.key ]: '' } );
			} else {
				this.sfxOpen = row.id;
				write( c, { nm_scroll_fx: 'yes', [ row.key ]: 'yes' } );
			}
		},
	};
}

/** The view's markup. */
function viewTemplate() {
	const back = t( __( 'Back to the effects', 'novamotion' ) );
	const close = btn( 'x', t( __( 'Close', 'novamotion' ) ), '@click="close()"' );
	return `
		<div class="nm-panel__head nm-panel__head--sub">
			${ btn( 'back', back, '@click="go( \'list\' )"' ) }
			<span class="nm-panel__title nm-panel__title--center">${ t( __( 'Scroll Effects', 'novamotion' ) ) }</span>
			${ close }
		</div>
		<div class="nm-panel__body">
			<section class="nm-panel__section">
				<div class="nm-panel__note">${ t( __( 'Move, fade, blur, rotate or scale the element as the page scrolls. Effects combine freely.', 'novamotion' ) ) }</div>
				<template x-for="r in sfxRows" :key="r.id">
					<div class="nm-panel__scrollfx">
						<div class="nm-panel__effect" :class="{ 'is-off': ! r.on }">
							<button type="button" class="nm-panel__item" :aria-expanded="r.on && sfxOpen === r.id" :title="r.text" @click="r.on ? ( sfxOpen = sfxOpen === r.id ? '' : r.id ) : sfxToggle( r )">
								<span class="nm-panel__item-name" x-text="r.text"></span>
							</button>
							<button type="button" class="nm-panel__switch" role="switch" :aria-checked="r.on" :aria-label="r.label" @click="sfxToggle( r )"><i></i></button>
						</div>
						<template x-if="r.on && sfxOpen === r.id"><div class="nm-panel__group nm-panel__group--fields">${ ROWS( 'r.rows' ) }</div></template>
					</div>
				</template>
			</section>
			<template x-if="sfxShared.length"><section class="nm-panel__group nm-panel__group--fields">${ ROWS( 'sfxShared' ) }</section></template>
			<template x-if="sfxTeaser"><div class="nm-panel__group nm-panel__group--pro">
				<div class="nm-panel__teaser" :class="{ 'is-open': teaser === sfxTeaser.id }">
					<button type="button" class="nm-panel__pick nm-panel__pick--pro" aria-disabled="true" :aria-expanded="teaser === sfxTeaser.id" @click="teaser = teaser === sfxTeaser.id ? '' : sfxTeaser.id">
						<span class="nm-panel__item-icon" x-html="ico( sfxTeaser.icon )"></span><span class="nm-panel__item-name" x-text="sfxTeaser.label"></span><span class="nm-panel__badge">${ t( __( 'Pro', 'novamotion' ) ) }</span>
					</button>
					<template x-if="teaser === sfxTeaser.id"><div class="nm-panel__teaser-body">
						<p x-text="sfxTeaser.summary"></p>
						<a class="nm-panel__teaser-link" :href="sfxProUrl" target="_blank" rel="noopener noreferrer">${ t( __( 'Get Pro', 'novamotion' ) ) }</a>
					</div></template>
				</div>
			</div></template>
		</div>`;
}

/** Register the effect kind (the Add list's entry) and its view. */
export function registerScrollEffectsView() {
	registerView( VIEW, {
		template: viewTemplate(),
		data,
		// Stays open on the same element; another one: the panel's choice.
		onSelect: ( c, changed ) => ( changed ? '' : VIEW ),
	} );

	registerEffectKind( 'scrollfx', {
		label: __( 'Scroll Effects', 'novamotion' ),
		group: 'scroll',
		key: 'nm_scroll_fx',
		icon: () => 'scroll-effects',
		name: effectName,
		// The six rows and Relative to: removing it puts them back to their defaults.
		owns: ( name ) => 'nm_scroll_fx' === name || name.startsWith( 'nm_sfx_' ),
		// Its editor is the view above, not a list of rows.
		view: VIEW,
	} );
}
