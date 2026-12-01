/**
 * What NovaMotion Pro adds, shown sparingly inside the Motion panel (D-42,
 * D-52): in the Add list, each in its own category, dimmed with a small crown (D-59)
 * on the right; pressed, a short line about it and a link to read more.
 * Nothing here opens by itself, nothing is a locked control, and nothing is
 * shown outside NovaMotion's own panel.
 *
 * The list lives in PHP and nowhere else (Elementor\EditorAssets::pro_teasers()):
 * `novaMotion.config.pro.teasers`, each { id, label, icon, group, summary,
 * where? }, through the `novamotion_editor_config` filter. NovaMotion Pro
 * empties the list, so with Pro active there are none; and when it registers
 * an effect kind with the same id as an entry (registry.js
 * registerEffectKind), the real one replaces that entry.
 */
import { kindOf } from './registry.js';

/** The link: the one the settings screen uses (Admin\ProLink::url()), empty when it is hidden. */
export const proUrl = () => String( window.novaMotion?.config?.pro?.url || '' );

/**
 * The teasers the config lists, matching a search, minus those NovaMotion Pro
 * has a real effect kind for.
 *
 * @param {string} query What the Add list's search holds.
 * @param {string} [where] Where they are shown: the Add list ('add') or a view of its own ('scrollfx', 'draw').
 * @return {{ id: string, label: string, icon: string, group: string, summary: string }[]}
 */
export function teasers( query = '', where = 'add' ) {
	const list = window.novaMotion?.config?.pro?.teasers;
	if ( ! Array.isArray( list ) || ! list.length || ! proUrl() ) return [];
	const q = String( query ).trim().toLowerCase();
	return list
		.filter( ( p ) => p && 'object' === typeof p && p.id && p.label && ( p.where || 'add' ) === where && ! kindOf( p.id ) )
		.map( ( p ) => ( {
			id: String( p.id ),
			label: String( p.label ),
			icon: String( p.icon || 'presets' ),
			group: String( p.group || '' ),
			summary: String( p.summary || '' ),
		} ) )
		.filter( ( p ) => ! q || p.label.toLowerCase().includes( q ) );
}
