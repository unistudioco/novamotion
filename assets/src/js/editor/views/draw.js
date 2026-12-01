/**
 * The SVG Draw view of the Motion panel: one line with a switch that, when on,
 * reads as a summary ("In view · Draw in · 1.5 s · stagger 0.1") and opens
 * Start, Direction, Duration, Delay, Easing, Stagger, Fill, Play Once and the
 * Target Selector. Switching it writes the stored key `nm_draw`; the rows
 * write the others (`nm_draw_*`), from Elementor's own control definitions, so
 * the panel cannot offer what the controls do not.
 *
 * Two notes come from the canvas, where the element is drawn:
 *   - the element holds an `<img src="….svg">` and no inline `<svg>`: the
 *     browser gives page script no access to an SVG loaded as an image, so it
 *     cannot be drawn (and what to do instead);
 *   - the engine reports shapes with no stroke (`data-nm-draw-skipped`): fill-
 *     only artwork has no outline to draw.
 *
 * Below, one Pro-badged entry (D-42): scroll-scrubbed draw, Motion Path and
 * morph — a short line and a link, shown only while the config lists it
 * (`pro.teasers`, which NovaMotion Pro empties).
 *
 * Registered through the panel's own extension points (registry.js
 * registerView and registerSection), like an extension's views.
 */
import { __, _n, sprintf } from '../../lib/i18n.js';
import { controlsOf, selected, write } from '../elementor.js';
import { rows } from '../fields.js';
import { registerSection, registerView } from '../registry.js';
import { ROWS, btn, q, t } from '../ui.js';
import { teasers, proUrl } from '../pro-teasers.js';
import { displaySettings } from '../../attributes/settings.js';
import { values } from '../../attributes/draw.js';
import { number } from '../../attributes/php.js';

export const VIEW = 'draw';

/** The rows of the group, in the order the controls are registered. */
const KEYS = [ 'start', 'dir', 'duration', 'delay', 'ease', 'stagger', 'fill', 'once', 'target' ].map( ( k ) => 'nm_draw_' + k );

const vocab = () => window.novaMotion?.config?.vocab || null;

/** How long to wait after a change for Elementor to draw the element again, before reading it. */
const REDRAW_MS = 450;

/**
 * One line for the cleaned settings: "In view · Draw in · 1.5 s · stagger 0.1".
 *
 * @param {{ start: string, dir: string, duration: number, delay: number, stagger: number, fill: string }} v Draw's values.
 */
export function summaryOf( v ) {
	const start = { view: __( 'In view', 'novamotion' ), load: __( 'On load', 'novamotion' ) };
	const dir = { in: __( 'Draw in', 'novamotion' ), out: __( 'Draw out', 'novamotion' ), 'in-out': __( 'In-out', 'novamotion' ) };
	const parts = [ start[ v.start ] || v.start, dir[ v.dir ] || v.dir ];
	/* translators: %s: seconds, e.g. "1.5 s". */
	parts.push( sprintf( __( '%s s', 'novamotion' ), number( v.duration ) ) );
	/* translators: %s: seconds before the draw starts, e.g. "delay 0.5". */
	if ( v.delay > 0 ) parts.push( sprintf( __( 'delay %s', 'novamotion' ), number( v.delay ) ) );
	/* translators: %s: seconds between one path and the next, e.g. "stagger 0.1". */
	if ( v.stagger > 0 ) parts.push( sprintf( __( 'stagger %s', 'novamotion' ), number( v.stagger ) ) );
	if ( 'fade' === v.fill ) parts.push( __( 'fill fades in', 'novamotion' ) );
	return parts.join( ' · ' );
}

/** The element as drawn in the canvas, or null. */
const canvasEl = ( c ) => c?.view?.el || null;

/** Whether the element's content is an SVG loaded as an image and holds no inline SVG to draw. */
function imageOnly( c ) {
	const el = canvasEl( c );
	if ( ! el?.querySelector || el.querySelector( 'svg' ) ) return false;
	return Array.from( el.querySelectorAll( 'img' ) ).some( ( img ) => /\.svg(\?|#|$)|^data:image\/svg\+xml/i.test( img.getAttribute( 'src' ) || '' ) );
}

/** How many shapes the engine left undrawn for want of a stroke (0 when it says nothing). */
function skippedShapes( c ) {
	const n = parseInt( canvasEl( c )?.getAttribute?.( 'data-nm-draw-skipped' ) || '0', 10 );
	return Number.isFinite( n ) && n > 0 ? n : 0;
}

/** What the view and the list entry share. */
function data() {
	return {
		get drawSupported() {
			this.rev; // eslint-disable-line no-unused-expressions
			return !! controlsOf( selected() ).nm_draw;
		},
		get drawOn() {
			this.rev; // eslint-disable-line no-unused-expressions
			const c = selected();
			const v = vocab();
			const s = c && v ? displaySettings( c ) : null;
			return !! s && !! values( v, s );
		},
		get drawText() {
			this.rev; // eslint-disable-line no-unused-expressions
			const c = selected();
			const v = vocab();
			const s = c && v ? displaySettings( c ) : null;
			const own = s && values( v, s );
			return own ? summaryOf( own ) : __( 'SVG Draw', 'novamotion' );
		},
		get drawRows() {
			this.rev; // eslint-disable-line no-unused-expressions
			return this.drawOn ? rows( selected(), KEYS ) : [];
		},
		get drawMeta() {
			return this.drawOn ? __( 'on', 'novamotion' ) : '';
		},
		get drawNotes() {
			this.rev; // eslint-disable-line no-unused-expressions
			if ( ! this.drawOn ) return [];
			const c = selected();
			const notes = [];
			if ( imageOnly( c ) ) {
				notes.push( __( 'This SVG is an image and cannot be drawn — use the Icon widget with an uploaded SVG, or paste the SVG into an HTML widget', 'novamotion' ) );
			}
			const skipped = skippedShapes( c );
			if ( skipped ) {
				/* translators: %d: how many shapes have no stroke. */
				notes.push( sprintf( _n( 'Needs a stroke: %d shape has no stroke and is not drawn. Fill-only artwork has no outline to draw.', 'Needs a stroke: %d shapes have no stroke and are not drawn. Fill-only artwork has no outline to draw.', skipped, 'novamotion' ), skipped ) );
			}
			return notes;
		},
		get drawTeaser() {
			return teasers( '', VIEW ).find( ( p ) => 'drawscrub' === p.id ) || null;
		},
		get drawProUrl() {
			return proUrl();
		},

		/** Switch the group on or off: the master key only; the rest keep their values. */
		drawToggle() {
			const c = selected();
			if ( ! c ) return;
			write( c, { nm_draw: this.drawOn ? '' : 'yes' } );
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
			<span class="nm-panel__title nm-panel__title--center">${ t( __( 'SVG Draw', 'novamotion' ) ) }</span>
			${ close }
		</div>
		<div class="nm-panel__body">
			<section class="nm-panel__section">
				<div class="nm-panel__note">${ t( __( 'Draw the outlines of an inline SVG in or out, on page load or when it scrolls into view.', 'novamotion' ) ) }</div>
				<div class="nm-panel__draw">
					<div class="nm-panel__effect" :class="{ 'is-off': ! drawOn }">
						<button type="button" class="nm-panel__item" :title="drawText" @click="drawOn ? null : drawToggle()">
							<span class="nm-panel__item-name" x-text="drawText"></span>
						</button>
						<button type="button" class="nm-panel__switch" role="switch" :aria-checked="drawOn" aria-label="${ t( __( 'SVG Draw', 'novamotion' ) ) }" @click="drawToggle()"><i></i></button>
					</div>
					<template x-if="drawOn"><div class="nm-panel__group nm-panel__group--fields">${ ROWS( 'drawRows' ) }</div></template>
				</div>
				<template x-for="n in drawNotes" :key="n"><div class="nm-panel__note nm-panel__note--warn" role="status" x-text="n"></div></template>
			</section>
			<template x-if="drawTeaser"><div class="nm-panel__group nm-panel__group--pro">
				<div class="nm-panel__teaser" :class="{ 'is-open': teaser === drawTeaser.id }">
					<button type="button" class="nm-panel__pick" :aria-expanded="teaser === drawTeaser.id" @click="teaser = teaser === drawTeaser.id ? '' : drawTeaser.id">
						<span class="nm-panel__item-icon" x-html="ico( drawTeaser.icon )"></span><span class="nm-panel__item-name" x-text="drawTeaser.label"></span><span class="nm-panel__badge">${ t( __( 'Pro', 'novamotion' ) ) }</span>
					</button>
					<template x-if="teaser === drawTeaser.id"><div class="nm-panel__teaser-body">
						<p x-text="drawTeaser.text"></p>
						<a class="nm-panel__teaser-link" :href="drawProUrl" target="_blank" rel="noopener noreferrer">${ t( __( 'See NovaMotion Pro', 'novamotion' ) ) }</a>
					</div></template>
				</div>
			</div></template>
		</div>`;
}

/** Register the view and its entry on the panel's list. */
export function registerDrawView() {
	registerView( VIEW, {
		template: viewTemplate(),
		data,
		// Stays open on the same element; another one: the panel's choice.
		onSelect: ( c, changed ) => ( changed ? '' : VIEW ),
		// The notes read the canvas, which Elementor draws again a moment after an edit.
		onChange() {
			window.clearTimeout( this._drawTimer );
			this._drawTimer = window.setTimeout( () => {
				this.rev++;
			}, REDRAW_MS );
		},
	} );

	registerSection( 'list', {
		template: `<template x-if="drawSupported"><section class="nm-panel__section nm-panel__section--tight">
			<button type="button" class="nm-panel__item nm-panel__draw-open" @click="go( ${ q( VIEW ) } )">
				<span class="nm-panel__item-icon" x-html="ico( 'path' )"></span><span class="nm-panel__item-name">${ t( __( 'SVG Draw', 'novamotion' ) ) }</span><span class="nm-panel__item-meta" x-text="drawMeta"></span>
			</button>
		</section></template>`,
	} );
}
