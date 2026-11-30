/**
 * What NovaMotion Pro adds, shown sparingly at the end of the panel's Add
 * list (D-42): each a name with a "Pro" badge; pressed, a short line about
 * it and a link to read more. Nothing here opens by itself, nothing is a
 * locked control, and nothing is shown outside NovaMotion's own panel.
 *
 * Defined here and nowhere else. Which ones show is config: PHP lists their
 * ids in `novaMotion.config.pro.teasers` (Elementor\EditorAssets), through the
 * `novamotion_editor_config` filter — NovaMotion Pro empties the list, so
 * with Pro active there are none.
 */
import { __ } from '../lib/i18n.js';

/** Every teaser, by id. */
function all() {
	return {
		ai: {
			icon: 'presets',
			label: __( 'Create with AI', 'novamotion' ),
			text: __( 'Describe the motion you want; the assistant builds it on the page, ready to adjust.', 'novamotion' ),
		},
		customize: {
			icon: 'customize',
			label: __( 'Customize an effect', 'novamotion' ),
			text: __( 'Tune where an effect comes from — distance, scale, rotation, blur and clip — beyond the presets.', 'novamotion' ),
		},
		keyframes: {
			icon: 'path',
			label: __( 'Keyframes', 'novamotion' ),
			text: __( 'Move an element through keyframes on the Timeline, with a track per property and curves you draw.', 'novamotion' ),
		},
	};
}

/** The link, from config (D-30: the website). */
export const proUrl = () => String( window.novaMotion?.config?.pro?.url || '' );

/**
 * The teasers the config lists, matching a search.
 *
 * @param {string} query What the Add list's search holds.
 * @return {{ id: string, icon: string, label: string, text: string }[]}
 */
export function teasers( query = '' ) {
	const ids = window.novaMotion?.config?.pro?.teasers;
	if ( ! Array.isArray( ids ) || ! ids.length || ! proUrl() ) return [];
	const defs = all();
	const q = String( query ).trim().toLowerCase();
	return ids.filter( ( id ) => defs[ id ] ).map( ( id ) => Object.assign( { id }, defs[ id ] ) ).filter( ( p ) => ! q || p.label.toLowerCase().includes( q ) );
}
