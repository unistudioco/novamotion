/**
 * The settings screen's markup, for Alpine (admin.js) to run. Core classes
 * where core has them: `.postbox` sections, `.form-table`, `.button`,
 * `.notice`. Every string goes through wp.i18n with the 'novamotion' domain
 * as a literal, so `wp i18n make-pot` finds it.
 */
import { __ } from '../lib/i18n.js';

/** Escape for HTML text and attribute values: translations are not trusted markup. */
const esc = ( text ) => String( text ).replace( /&/g, '&amp;' ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' ).replace( /"/g, '&quot;' ).replace( /'/g, '&#039;' );

/** The sections and the settings each one owns (for Reset to defaults). */
export const SECTIONS = [
	{ id: 'scroll', keys: [ 'smooth_scroll', 'smooth_scroll_speed' ] },
	{ id: 'anchors', keys: [ 'smooth_anchors', 'smooth_anchors_offset' ] },
	{ id: 'data', keys: [ 'delete_data' ] },
];

/**
 * The "Learn more" link of the Pro hint. The address comes from PHP (boot data
 * `proUrl`, already cleaned, filter `novamotion_pro_url`); without one there is no link.
 */
const proLink = () => {
	const url = ( window.novaMotionSettings || {} ).proUrl;
	if ( ! url ) {
		return '';
	}
	return ` <a href="${ esc( url ) }" target="_blank" rel="noopener noreferrer">${ esc( __( 'Learn more', 'novamotion' ) ) }<span class="screen-reader-text"> ${ esc( __( '(opens in a new tab)', 'novamotion' ) ) }</span></a>`;
};

/** A switch row: a real checkbox (role switch), so keyboard and screen readers work. */
const switchRow = ( key, label, help ) => `
	<tr>
		<th scope="row"><label for="nm-${ key }">${ label }</label></th>
		<td>
			<span class="nm-switch">
				<input type="checkbox" role="switch" id="nm-${ key }" x-model="values.${ key }" aria-describedby="nm-${ key }-help">
				<span class="nm-switch__track" aria-hidden="true"></span>
			</span>
			<span class="nm-switch__state"><span x-show="values.${ key }">${ esc( __( 'On', 'novamotion' ) ) }</span><span x-show="! values.${ key }">${ esc( __( 'Off', 'novamotion' ) ) }</span></span>
			<p class="description" id="nm-${ key }-help">${ help }</p>
		</td>
	</tr>`;

/** A number row. */
const numberRow = ( key, label, help, attrs, unit = '' ) => `
	<tr>
		<th scope="row"><label for="nm-${ key }">${ label }</label></th>
		<td>
			<input type="number" class="small-text" id="nm-${ key }" x-model="values.${ key }" ${ attrs } aria-describedby="nm-${ key }-help" :aria-invalid="errors.${ key } ? 'true' : 'false'">
			${ unit ? `<span class="nm-unit">${ unit }</span>` : '' }
			<p class="nm-field-error" x-show="errors.${ key }" x-text="errors.${ key }"></p>
			<p class="description" id="nm-${ key }-help">${ help }</p>
		</td>
	</tr>`;

/** A section: a postbox with its title, a reset link and its rows. */
const section = ( id, title, intro, rows ) => `
	<div class="postbox nm-section" id="nm-section-${ id }">
		<div class="postbox-header">
			<h2 class="hndle">${ title }</h2>
			<div class="nm-section__actions">
				<button type="button" class="button-link nm-reset" @click="reset( '${ id }' )" :disabled="saving" aria-label="${ esc( __( 'Reset to defaults', 'novamotion' ) ) }: ${ title }">${ esc( __( 'Reset to defaults', 'novamotion' ) ) }</button>
			</div>
		</div>
		<div class="inside">
			<p class="nm-section__intro">${ intro }</p>
			<table class="form-table" role="presentation"><tbody>${ rows }</tbody></table>
		</div>
	</div>`;

export function view() {
	return `
	<form class="nm-settings" x-data="nmSettings" @submit.prevent="save()" novalidate>
		<div class="nm-notices" aria-live="polite" aria-atomic="true">
			<template x-if="notice">
				<div class="notice inline" :class="'notice-' + notice.kind">
					<p x-text="notice.text"></p>
					<template x-if="notice.details.length">
						<ul><template x-for="line in notice.details" :key="line"><li x-text="line"></li></template></ul>
					</template>
				</div>
			</template>
		</div>

		${ section(
			'scroll',
			esc( __( 'Smooth scroll', 'novamotion' ) ),
			esc( __( 'Glide the page when visitors scroll with the wheel or trackpad, on every page of the site.', 'novamotion' ) ),
			switchRow( 'smooth_scroll', esc( __( 'Smooth scrolling', 'novamotion' ) ), esc( __( 'Off by default. Visitors who ask their device for reduced motion always get the normal scroll.', 'novamotion' ) ) ) +
			numberRow( 'smooth_scroll_speed', esc( __( 'Smoothness', 'novamotion' ) ), esc( __( 'From 1 (glides the longest) to 10 (most immediate). 5 is a good start.', 'novamotion' ) ), 'min="1" max="10" step="1" inputmode="numeric"' )
		) }

		${ section(
			'anchors',
			esc( __( 'Smooth anchors', 'novamotion' ) ),
			esc( __( 'Links to a section of the same page (like #contact) glide there instead of jumping.', 'novamotion' ) ),
			switchRow( 'smooth_anchors', esc( __( 'Smooth anchor links', 'novamotion' ) ), esc( __( 'Off by default: it changes how every in-page link behaves.', 'novamotion' ) ) ) +
			numberRow( 'smooth_anchors_offset', esc( __( 'Stop offset', 'novamotion' ) ), esc( __( 'How far below the top of the window the page stops, so a sticky header does not cover the section. Leave empty to measure the header when the link is clicked. From 0 to 400.', 'novamotion' ) ), 'min="0" max="400" step="1" inputmode="numeric"', esc( __( 'px', 'novamotion' ) ) )
		) }

		${ section(
			'data',
			esc( __( 'Data', 'novamotion' ) ),
			esc( __( 'What happens to NovaMotion’s data when you delete the plugin.', 'novamotion' ) ),
			switchRow( 'delete_data', esc( __( 'Delete data on uninstall', 'novamotion' ) ), esc( __( 'Remove these settings when the plugin is deleted. The motion you added to your pages stays in Elementor either way.', 'novamotion' ) ) )
		) }

		<p class="submit">
			<button type="submit" class="button button-primary" :disabled="saving" :aria-busy="saving ? 'true' : 'false'" >
				<span x-show="! saving">${ esc( __( 'Save changes', 'novamotion' ) ) }</span><span x-show="saving">${ esc( __( 'Saving…', 'novamotion' ) ) }</span>
			</button>
		</p>

		<p class="description nm-pro-hint">${ esc( __( 'Per-device control, page transitions, preloader and site cursor are in NovaMotion Pro.', 'novamotion' ) ) }${ proLink() }</p>
	</form>`;
}
