/**
 * The easing view: an effect's easing by name, with a picture of the curve
 * it plays and a square that rides it in the effect's Time.
 *
 * Tabs: Instant (no easing: Time 0), Ease (the named curves), Spring (the
 * named springs). The picture is read-only (D-38): editing a curve, and an
 * easing that is its own data (a clip's, a keyframe's), are NovaMotion Pro's,
 * through registry.js registerEase() and an 'ease' section.
 *
 * Ported from ns-framework assets/src/js/motion-editor/index.js
 * (@62ac893): the `ease` view and its methods, less the Bezier field, the
 * handles and Mirror.
 */
import { __ } from '../../lib/i18n.js';
import { controlsOf, get, visible, write } from '../elementor.js';
import { rows } from '../fields.js';
import { cssOf, pathOf, sample, toGraph } from '../curves.js';
import { easeFor, sectionsAt } from '../registry.js';
import { SELECT, FIELD, q, t } from '../ui.js';

const GRAPH = { w: 293, h: 220 };
const isSpring = ( v ) => /^spring-/.test( String( v || '' ) );

/** The view's markup. */
export function EASE_VIEW( { back, close } ) {
	const ease = t( __( 'Ease', 'novamotion' ) );
	const spring = t( __( 'Spring', 'novamotion' ) );
	return `
	<template x-if="view === 'ease'"><div class="nm-panel__view">
		<div class="nm-panel__head nm-panel__head--sub">
			${ back( 'go( easeFrom )', t( __( 'Back', 'novamotion' ) ) ) }
			<span class="nm-panel__title nm-panel__title--center">${ t( __( 'Easing', 'novamotion' ) ) }</span>
			${ close }
		</div>
		<div class="nm-panel__body"><div class="nm-panel__ease">
			<div class="nm-panel__tabs" role="tablist" aria-label="${ t( __( 'Easing kind', 'novamotion' ) ) }">
				<template x-if="easeTiming.time"><button type="button" role="tab" :aria-selected="easeTab === 'instant'" :class="{ 'is-on': easeTab === 'instant' }" @click="setInstant()">${ t( __( 'Instant', 'novamotion' ) ) }</button></template>
				<button type="button" role="tab" :aria-selected="easeTab === 'curve'" :class="{ 'is-on': easeTab === 'curve' }" @click="setTab( 'curve' )">${ ease }</button>
				<template x-if="springOptions.length"><button type="button" role="tab" :aria-selected="easeTab === 'spring'" :class="{ 'is-on': easeTab === 'spring' }" @click="setTab( 'spring' )">${ spring }</button></template>
			</div>
			<div class="nm-panel__graph" :class="{ 'is-instant': easeTab === 'instant' }">
				<svg viewBox="0 0 ${ GRAPH.w } ${ GRAPH.h }" width="${ GRAPH.w }" height="${ GRAPH.h }" aria-hidden="true">
					<path class="nm-panel__graph-curve" :d="easeTab === 'instant' ? easeStep : easePath"></path>
					<circle class="nm-panel__graph-end" r="6" :cx="easePt( 0, 0 )[0]" :cy="easePt( 0, 0 )[1]"></circle>
					<circle class="nm-panel__graph-end" r="6" :cx="easePt( 1, 1 )[0]" :cy="easePt( 1, 1 )[1]"></circle>
				</svg>
			</div>
			<template x-if="easeTab === 'curve'"><div class="nm-panel__ease-rows">
				<div class="nm-panel__row nm-panel__row--ease">
					<span class="nm-panel__label">${ ease }</span>
					<div class="nm-panel__ctl">${ SELECT( 'easeCurves', 'easeValue', 'setEase( v )', q( __( 'Ease', 'novamotion' ) ) ) }</div>
				</div>
			</div></template>
			<template x-if="easeTab === 'spring'"><div class="nm-panel__ease-rows">
				<div class="nm-panel__row nm-panel__row--ease">
					<span class="nm-panel__label">${ spring }</span>
					<div class="nm-panel__ctl">${ SELECT( 'springOptions', 'easeValue', 'setEase( v )', q( __( 'Spring', 'novamotion' ) ) ) }</div>
				</div>
			</div></template>
			${ sectionsAt( 'ease' ).map( ( s ) => s.template || '' ).join( '' ) }
			<div class="nm-panel__ease-rows">
				<template x-for="r in easeTimingRows" :key="r.name">
					<div class="nm-panel__row nm-panel__row--ease">
						<span class="nm-panel__label" x-text="r.label"></span>
						${ FIELD() }
					</div>
				</template>
				<div class="nm-panel__row nm-panel__row--ease">
					<span class="nm-panel__label">${ t( __( 'Preview', 'novamotion' ) ) }</span>
					<div class="nm-panel__ctl"><button type="button" class="nm-panel__ride" @click="ride()" aria-label="${ t( __( 'Preview the easing', 'novamotion' ) ) }"><i></i></button></div>
				</div>
			</div>
		</div></div>
	</div></template>`;
}

/**
 * The view's state and methods, merged into the panel's component.
 *
 * @param {{ root: () => HTMLElement|null, nextTick: ( fn: Function ) => void, selected: () => Object|null }} env
 */
export function easeMixin( env ) {
	const c = () => env.selected();
	return {
		ease: null,
		easeFrom: 'edit',
		easeTab: 'curve',

		/** Open the easing of a setting, or `owner:ease` for one registered with registerEase(). */
		openEase( name ) {
			const owner = String( name || '' ).replace( /:ease$/, '' );
			this.easeFrom = this.view;
			if ( owner !== name && easeFor( owner ) ) {
				this.ease = owner;
				this.easeTab = isSpring( this.easeValue ) ? 'spring' : 'curve';
				this.go( 'ease' );
				return;
			}
			this.ease = name;
			const time = this.easeTiming.time;
			this.easeTab = time && 0 === Number( get( c(), time ) ) ? 'instant' : ( isSpring( get( c(), name ) ) ? 'spring' : 'curve' );
			this.go( 'ease' );
		},
		/** The registered owner of an easing that is its own data, or null for a setting's. */
		get easeOwner() {
			return easeFor( this.ease );
		},
		get easeValue() {
			this.rev; // eslint-disable-line no-unused-expressions
			const own = this.easeOwner;
			if ( own ) return own.value?.( c() ) || 'smooth';
			return get( c(), this.ease ) ?? '';
		},
		get easeOptions() {
			const own = this.easeOwner;
			const r = rows( c(), [ own ? 'nm_ease' : this.ease ] )[ 0 ];
			const options = r ? r.options : [];
			// Its own easing has no "default".
			return own ? ( own.options ? own.options( options ) : options.filter( ( [ v ] ) => '' !== v ) ) : options;
		},
		/** The Ease tab's list: everything but the springs (the Spring tab has those). */
		get easeCurves() {
			return this.easeOptions.filter( ( [ v ] ) => ! isSpring( v ) );
		},
		/** The Spring tab's list, by their short names. */
		get springOptions() {
			return this.easeOptions.filter( ( [ v ] ) => isSpring( v ) ).map( ( [ v, l ] ) => [ v, String( l ).replace( /^[^:]*:\s*/, '' ) ] );
		},
		/**
		 * The effect's own Time and Delay: the duration and delay beside this
		 * easing (nm_ease → nm_duration, nm_interaction_ease →
		 * nm_interaction_duration…), when they exist and show.
		 */
		get easeTiming() {
			this.rev; // eslint-disable-line no-unused-expressions
			if ( this.easeOwner ) return { time: '', delay: '' };
			const base = String( this.ease || '' ).replace( /_eas(e|ing)$/, '' );
			const pick = ( n ) => ( controlsOf( c() )[ n ] && visible( c(), n ) ? n : '' );
			return { time: pick( base + '_duration' ), delay: pick( base + '_delay' ) };
		},
		get easeTimingRows() {
			this.rev; // eslint-disable-line no-unused-expressions
			const own = this.easeOwner;
			if ( own ) return own.rows ? own.rows( c() ) : [];
			const timing = this.easeTiming;
			const names = [ timing.time, timing.delay ].filter( Boolean );
			// Time and Delay, each with a track (a number control has none of its own).
			return rows( c(), names ).map( ( r ) => Object.assign( r, {
				label: r.name === timing.time ? __( 'Time', 'novamotion' ) : __( 'Delay', 'novamotion' ),
				track: true,
				min: r.min ?? 0,
				max: r.max ?? ( 'ms' === r.unit ? 3000 : 3 ),
				step: 'any' === r.step || ! r.step ? ( 'ms' === r.unit ? 10 : 0.05 ) : r.step,
			} ) );
		},
		/** The curve as CSS: a named easing's, or what an extension draws for a value it added. */
		get easeCss() {
			this.rev; // eslint-disable-line no-unused-expressions
			const value = this.easeValue;
			const own = this.easeOwner;
			const drawn = own ? own.css?.( c(), value ) : easeFor( '*' )?.css?.( c(), this.ease, value );
			return drawn || cssOf( value );
		},
		get easePath() {
			return pathOf( sample( this.easeCss ), GRAPH.w, GRAPH.h );
		},
		/** Instant: no curve, a jump at the start. */
		get easeStep() {
			return pathOf( [ [ 0, 0 ], [ 0, 1 ], [ 1, 1 ] ], GRAPH.w, GRAPH.h );
		},
		easePt( x, y ) {
			return toGraph( x, y, GRAPH.w, GRAPH.h );
		},
		/** Back from Instant: the effect's own duration again. */
		restoreTime( values ) {
			const time = this.easeTiming.time;
			if ( time && 0 === Number( get( c(), time ) ) ) {
				const d = controlsOf( c() )[ time ]?.default;
				values[ time ] = Number( d ) > 0 ? d : ( /\(ms\)/.test( controlsOf( c() )[ time ]?.label || '' ) ? 400 : 0.6 );
			}
			return values;
		},
		setTab( tab ) {
			const value = this.easeValue;
			const springs = this.springOptions;
			const own = this.easeOwner;
			if ( own ) {
				if ( 'spring' === tab && ! isSpring( value ) && springs.length ) own.set?.( c(), 'ease', springs[ 0 ][ 0 ] );
				if ( 'curve' === tab && isSpring( value ) ) own.set?.( c(), 'ease', 'smooth' );
				this.easeTab = tab;
				this.ride();
				return;
			}
			const values = this.restoreTime( {} );
			if ( 'spring' === tab && ! isSpring( value ) && springs.length ) values[ this.ease ] = springs[ 0 ][ 0 ];
			if ( 'curve' === tab && isSpring( value ) ) values[ this.ease ] = controlsOf( c() )[ this.ease ]?.default ?? '';
			if ( Object.keys( values ).length ) write( c(), values );
			this.easeTab = tab;
			this.ride();
			this.showEdit();
		},
		setInstant() {
			const time = this.easeTiming.time;
			if ( ! time ) return;
			write( c(), { [ time ]: 0 } );
			this.easeTab = 'instant';
			this.ride();
			this.showEdit();
		},
		setEase( value ) {
			const own = this.easeOwner;
			if ( own ) {
				own.set?.( c(), 'ease', value );
				this.easeTab = isSpring( value ) ? 'spring' : 'curve';
				this.ride();
				return;
			}
			write( c(), this.restoreTime( { [ this.ease ]: value } ) );
			this.easeTab = isSpring( value ) ? 'spring' : 'curve';
			this.ride();
			this.showEdit();
		},
		/**
		 * The Preview bar: the square rides the easing from start to end, in
		 * the effect's Time. Its path is the curve itself, sampled (springs,
		 * bounces and overshoot included), so what it does is what the curve
		 * says; a quarter of the bar is kept free at each end for overshoot.
		 */
		ride() {
			env.nextTick( () => {
				const bar = env.root()?.querySelector( '.nm-panel__ride' );
				const square = bar?.querySelector( 'i' );
				if ( ! bar || ! square || ! square.animate ) return;
				const reduce = window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;
				const span = bar.clientWidth - square.offsetWidth - 8;
				const at = ( y ) => 4 + span * ( ( Math.min( 1.25, Math.max( -0.25, y ) ) + 0.25 ) / 1.5 );
				const points = 'instant' === this.easeTab ? [ [ 0, 1 ], [ 1, 1 ] ] : sample( this.easeCss, 60 );
				square.getAnimations().forEach( ( a ) => a.cancel() );
				if ( reduce ) {
					square.style.transform = `translateX(${ at( 1 ) - 4 }px)`;
					return;
				}
				// The Web Animations API on the panel's own square (editor UI, not page
				// motion: the motion kit is for the page).
				square.animate(
					points.map( ( [ x, y ] ) => ( { offset: Math.min( 1, Math.max( 0, x ) ), transform: `translateX(${ at( y ) - 4 }px)` } ) ),
					{ duration: Math.max( 1, this.rideSeconds * 1000 ), easing: 'linear', fill: 'forwards' }
				);
			} );
		},
		get rideSeconds() {
			const own = this.easeOwner;
			if ( own ) return Math.min( 4, Math.max( 0.05, Number( own.duration?.( c() ) ) || 0.6 ) );
			const time = this.easeTiming.time;
			if ( 'instant' === this.easeTab ) return 0;
			let seconds = time ? Number( get( c(), time ) ) : 0.6;
			if ( ! Number.isFinite( seconds ) || seconds <= 0 ) seconds = 0.6;
			if ( time && /\(ms\)/.test( controlsOf( c() )[ time ]?.label || '' ) ) seconds /= 1000;
			return Math.min( 4, seconds );
		},
	};
}
