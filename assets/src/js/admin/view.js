/**
 * The settings screen's markup, for Alpine (admin.js) to run: the header, the
 * cards and the toast, in classes scoped under `.nm-admin` (css/admin.css).
 * Every string goes through wp.i18n with the 'novamotion' domain as a
 * literal, so `wp i18n make-pot` finds it.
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
 * The mark in the header tile: a placeholder (a star with two trails) until the
 * final logo is chosen. It is the only place the mark is drawn; swap this one
 * SVG (it takes its colour from the tile's `color`).
 */
const LOGO = '<svg class="nm-ic" style="--nm-is:24px" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M15.5 3.5l1.9 4.6 4.6 1.9-4.6 1.9-1.9 4.6-1.9-4.6-4.6-1.9 4.6-1.9z"/><rect x="2" y="13.5" width="8" height="2" rx="1"/><rect x="4" y="17.5" width="6" height="2" rx="1"/></svg>';

/** Small icons for the toast and its close button (stroke, drawn here, no icon font). */
const ICONS = {
	check: '<path d="M4 12.5l5 5L20 6.5"/>',
	x: '<path d="M6 6l12 12M18 6L6 18"/>',
	info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>',
};
export const icon = ( name, size = 16 ) => `<svg class="nm-ic" style="--nm-is:${ size }px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ ICONS[ name ] }</svg>`;

/**
 * The Get Pro button in the header: a sparkle and the label, opening the Pro
 * page in a new tab. The address comes from PHP (boot data `proUrl`, already
 * cleaned, filter `novamotion_pro_url`); without one there is no button.
 */
const proButton = () => {
	const url = ( window.novaMotionSettings || {} ).proUrl;
	if ( ! url ) {
		return '';
	}
	return `
			<svg class="nm-pro-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs><linearGradient id="nm-pro-grad" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#f08a3c"/><stop offset=".4" stop-color="#e0559a"/><stop offset=".72" stop-color="#8b6cf0"/><stop offset="1" stop-color="#2065f5"/></linearGradient></defs></svg>
			<a class="nm-btn nm-pro-btn" href="${ esc( url ) }" target="_blank" rel="noopener noreferrer"><span class="nm-pro-spark" aria-hidden="true"><svg class="nm-ic" style="--nm-is:16px" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2l2.3 7.7L22 12l-7.7 2.3L12 22l-2.3-7.7L2 12l7.7-2.3z"/></svg></span>${ esc( __( 'Get Pro', 'novamotion' ) ) }<span class="screen-reader-text"> ${ esc( __( '(opens in a new tab)', 'novamotion' ) ) }</span></a>`;
};

/** A row: label and help on the left, the control on the right. */
const row = ( key, label, help, control ) => `
		<div class="nm-srow">
			<div class="nm-srow-l">
				<label class="nm-slabel" for="nm-${ key }">${ label }</label>
				<p class="nm-shelp" id="nm-${ key }-help">${ help }</p>
			</div>
			<div class="nm-srow-c">
				${ control }
				<p class="nm-serr" role="alert" x-show="errors.${ key }" x-text="errors.${ key }"></p>
			</div>
		</div>`;

/** A switch row: a real checkbox (role switch), so keyboard and screen readers work. */
const switchRow = ( key, label, help ) => row( key, label, help, `
				<span class="nm-switch">
					<input type="checkbox" role="switch" id="nm-${ key }" x-model="values.${ key }" aria-describedby="nm-${ key }-help">
					<span class="nm-switch__track" aria-hidden="true"></span>
				</span>` );

/** A number row. */
const numberRow = ( key, label, help, attrs, unit = '' ) => row( key, label, help, `
				<div class="nm-unit">
					<input type="number" class="nm-input" id="nm-${ key }" x-model="values.${ key }" ${ attrs } aria-describedby="nm-${ key }-help" :aria-invalid="errors.${ key } ? 'true' : 'false'">
					${ unit ? `<span>${ unit }</span>` : '' }
				</div>` );

/** A card: its title, a quiet reset button and its rows. */
const section = ( id, title, intro, rows ) => `
	<section class="nm-scard" id="nm-section-${ id }" aria-labelledby="nm-s-${ id }">
		<div class="nm-scard-h">
			<div>
				<h3 id="nm-s-${ id }">${ title }</h3>
				<p class="nm-scard-intro">${ intro }</p>
			</div>
			<button type="button" class="nm-btn nm-ghost nm-reset" @click="reset( '${ id }' )" :disabled="saving" aria-label="${ esc( __( 'Reset to defaults', 'novamotion' ) ) }: ${ title }">${ esc( __( 'Reset to defaults', 'novamotion' ) ) }</button>
		</div>${ rows }
	</section>`;

export function view() {
	return `
	<form class="nm-settings" x-data="nmSettings" @submit.prevent="save()" novalidate>
		<header class="nm-shead">
			<div class="nm-shead-t">
				<span class="nm-smark" aria-hidden="true">${ LOGO }</span>
				<div>
					<h2>${ esc( __( 'NovaMotion', 'novamotion' ) ) }</h2>
					<p>${ esc( __( 'Site-wide options for smooth scrolling, anchor links and your data.', 'novamotion' ) ) }</p>
				</div>
			</div>
			<div class="nm-shead-acts">${ proButton() }
				<button type="submit" class="nm-btn nm-primary" :disabled="saving" :aria-busy="saving ? 'true' : 'false'">
					<span x-show="! saving">${ esc( __( 'Save changes', 'novamotion' ) ) }</span><span x-show="saving">${ esc( __( 'Saving…', 'novamotion' ) ) }</span>
				</button>
			</div>
		</header>

		<div class="nm-toasts" role="status" aria-live="polite" aria-atomic="true">
			<template x-if="notice">
				<div class="nm-toast" :class="'nm-toast--' + notice.kind">
					<span x-html="noticeIcon()"></span>
					<div>
						<span x-text="notice.text"></span>
						<template x-if="notice.details.length">
							<ul><template x-for="line in notice.details" :key="line"><li x-text="line"></li></template></ul>
						</template>
					</div>
					<button type="button" class="nm-toast__x" @click="notice = null" aria-label="${ esc( __( 'Dismiss', 'novamotion' ) ) }">${ icon( 'x', 14 ) }</button>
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
	</form>`;
}
