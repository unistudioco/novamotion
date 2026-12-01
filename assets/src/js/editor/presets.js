/**
 * Motion presets: finished looks, each a handful of the settings an effect
 * already has (no setting of their own). Picking one writes them in one undo
 * step. Every value is one of its control's own options.
 *
 * Registered with the panel's registry like NovaMotion Pro's (its Parallax,
 * the site's saved presets): registry.js registerPreset().
 *
 * Ported from ns-framework assets/src/js/motion-editor/presets.js
 * (@62ac893); Parallax (a Scroll Keyframes recipe) is NovaMotion Pro's.
 */
import { __ } from '../lib/i18n.js';
import { definePresetGroup, registerPreset } from './registry.js';

export function registerFreePresets() {
	definePresetGroup( 'appear', __( 'Appear', 'novamotion' ) );
	definePresetGroup( 'loop', __( 'Loop', 'novamotion' ) );
	definePresetGroup( 'interaction', __( 'Interaction', 'novamotion' ) );
	definePresetGroup( 'scroll', __( 'Scroll', 'novamotion' ) );

	registerPreset( 'appear', { label: __( 'Soft rise', 'novamotion' ), icon: 'rise-up', values: { nm_type: 'reveal', nm_effect: 'fade-up', nm_duration: 0.9, nm_ease: 'smooth' } } );
	registerPreset( 'appear', { label: __( 'Blur in', 'novamotion' ), icon: 'blur', values: { nm_type: 'reveal', nm_effect: 'blur-in', nm_duration: 0.8, nm_ease: 'smooth' } } );
	registerPreset( 'appear', { label: __( 'Pop', 'novamotion' ), icon: 'fade', values: { nm_type: 'reveal', nm_effect: 'pop', nm_duration: 0.6, nm_ease: 'overshoot' } } );
	registerPreset( 'appear', { label: __( 'Words rise', 'novamotion' ), icon: 'text-effects', values: { nm_type: 'split', nm_split_by: 'words', nm_effect: 'fade-up', nm_stagger: 'yes', nm_stagger_duration: 0.06 } } );
	registerPreset( 'loop', { label: __( 'Gentle float', 'novamotion' ), icon: 'loop', values: { nm_loop_on: 'yes', nm_loop: 'float' } } );
	registerPreset( 'loop', { label: __( 'Pulse', 'novamotion' ), icon: 'loop', values: { nm_loop_on: 'yes', nm_loop: 'pulse' } } );
	registerPreset( 'interaction', { label: __( 'Lift on hover', 'novamotion' ), icon: 'hover-click', values: { nm_interaction: 'hover', nm_interaction_effect: 'lift' } } );
	registerPreset( 'interaction', { label: __( 'Grow on hover', 'novamotion' ), icon: 'hover-click', values: { nm_interaction: 'hover', nm_interaction_effect: 'grow' } } );
	registerPreset( 'scroll', { label: __( 'Stick to the top', 'novamotion' ), icon: 'sticky', values: { nm_sticky: 'yes', nm_sticky_offset: 0 } } );
}
