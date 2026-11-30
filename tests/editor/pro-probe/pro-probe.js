/**
 * NovaMotion Pro Probe — the editor half. Registers, through
 * `window.novaMotion.panel` only, what a Pro feature would:
 *
 * - an effect kind ("Probe Wiggle", Scroll group) with its own icon;
 * - a row type of its own (the "Dial" row: a button, not a select);
 * - a view with its own state ("Probe view"), opened from a 'head' section;
 * - a preset, and a conflict clause on a free kind.
 *
 * Tests only (tests/editor/run.mjs); never shipped.
 */
const panel = window.novaMotion.panel;
const { ui } = panel;
const get = ( c, k ) => window.novaMotion.editor.get( c, k );

panel.registerIcon( 'probe', '<circle cx="8" cy="8" r="6" fill="currentColor"/>' );

panel.registerEffectKind( 'probe', {
	label: 'Probe Wiggle',
	group: 'scroll',
	key: 'nm_probe_on',
	icon: () => 'probe',
	owns: ( name ) => name.startsWith( 'nm_probe_' ),
	groups: [ [ '', [ 'nm_probe_amount', 'nm_probe_mode' ] ] ],
} );

panel.registerField( ( name ) => 'nm_probe_mode' === name, {
	type: 'probe-dial',
	row: ( c, name ) => ( { value: get( c, name ) || 'a' } ),
	template: '<div class="nm-panel__ctl"><button type="button" class="nm-panel__fld probe-dial" @click="set( r, r.value === \'a\' ? \'b\' : \'a\' )" x-text="\'Dial \' + r.value"></button></div>',
} );

panel.registerPreset( 'scroll', { label: 'Probe preset', icon: 'probe', values: { nm_probe_on: 'yes', nm_probe_amount: 7 } } );

// Magnetic cannot go on an element the probe wiggles.
panel.registerConflict( 'magnet', ( c ) => ( 'yes' === get( c, 'nm_probe_on' ) ? 'The probe wiggles this element' : '' ) );

panel.registerSection( 'head', {
	template: ui.btn( 'probe', 'Probe view', '@click="go( \'probe\' )"', 'probe-open' ),
} );

panel.registerView( 'probe', {
	template: `
		<div class="nm-panel__head nm-panel__head--sub">
			${ ui.btn( 'back', 'Back', '@click="go( \'list\' )"' ) }
			<span class="nm-panel__title nm-panel__title--center">Probe view</span>
		</div>
		<div class="nm-panel__body"><section class="nm-panel__section">
			<p class="probe-greeting" x-text="probeGreeting"></p>
			<button type="button" class="nm-panel__ghost probe-inc" @click="probeCount++">+1</button>
			<span class="probe-count" x-text="probeCount"></span>
		</section></div>`,
	data() {
		return {
			probeCount: 0,
			get probeGreeting() {
				return 'Probe ' + ( window.novaMotion.config.probe?.greeting || '' ) + ' on ' + this.element;
			},
		};
	},
	// Stays open on the same element; another element: the panel's choice.
	onSelect: ( c, changed ) => ( changed ? '' : 'probe' ),
	keys( event ) {
		if ( 'ArrowUp' !== event.key ) return false;
		this.probeCount += 10;
		return true;
	},
} );

window.novaMotionProbe = { ready: true };

// Its conflict layer (the twin of its `novamotion_conflict_rules` filter), a
// line of its own in the Scroll tab, and the tab marked while it is on.
const conflicts = window.novaMotion.conflicts;
conflicts.label( 'probe', 'Probe Wiggle' );
conflicts.register( ( s, resolved ) => {
	if ( 'yes' === s.nm_probe_on && 'yes' === s.nm_velocity_skew ) resolved.off = { ...resolved.off, velocity_skew: true };
	return resolved;
} );
conflicts.warn( ( s ) => ( { scroll: 'yes' === s.nm_probe_on && 'yes' === s.nm_velocity_skew ? [ { template: '%s takes the skew here.', args: [ 'Probe Wiggle' ] } ] : [] } ) );
conflicts.inUse( ( s ) => ( { scroll: 'yes' === s.nm_probe_on } ) );
