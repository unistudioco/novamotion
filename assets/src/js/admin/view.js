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
 * The mark in the header tile: the NovaMotion loop on its lime tile (D-48, D-49),
 * same artwork as assets/images/novamotion-icon.svg with colours from the
 * --nm-admin-brand tokens. It is the only place the mark is drawn in the admin
 * app; the clipPath id is unique to this page.
 */
const LOGO = '<svg class="nm-logo" width="48" height="48" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><rect width="48" height="48" rx="12" fill="var(--nm-admin-brand)"/><g clip-path="url(#nm-logo-clip)"><path d="M39.6128 27C39.4465 26.8162 36.644 23.7687 32.0865 21.9137C31.8178 19.6287 30.949 17.5512 29.574 15.95C27.6403 13.69 24.849 12.5 21.5003 12.5C14.8053 12.5 10.4615 18.4738 10.2803 18.7275C10.0482 19.0512 9.95423 19.4539 10.019 19.8469C10.0839 20.2399 10.3021 20.5911 10.6259 20.8231C10.9496 21.0552 11.3523 21.1491 11.7453 21.0843C12.1383 21.0195 12.4894 20.8012 12.7215 20.4775C12.7565 20.4225 16.3315 15.5 21.5003 15.5C23.9815 15.5 25.9315 16.3063 27.2978 17.8975C28.0309 18.7699 28.5604 19.7948 28.8478 20.8975C27.6082 20.6322 26.3441 20.499 25.0765 20.5C21.7015 20.5 18.8528 21.3912 16.8453 23.0787C15.0378 24.5987 14.0003 26.7225 14.0003 28.9062C14.0003 32.1825 16.4303 35.5 21.0765 35.5C27.5678 35.5 31.369 30.465 32.0603 25.1963C34.0376 26.1578 35.8387 27.4458 37.3878 29.0063C37.516 29.1643 37.6751 29.2946 37.8553 29.3892C38.0356 29.4838 38.2332 29.5407 38.4361 29.5565C38.639 29.5723 38.8431 29.5466 39.0358 29.4811C39.2285 29.4155 39.4058 29.3114 39.557 29.1751C39.7081 29.0388 39.83 28.8731 39.9151 28.6882C40.0002 28.5033 40.0468 28.303 40.052 28.0995C40.0572 27.896 40.021 27.6936 39.9454 27.5046C39.8699 27.3156 39.7567 27.1439 39.6128 27ZM27.0465 29.7175C26.0115 30.9875 24.1365 32.5 21.0765 32.5C18.2603 32.5 17.0003 30.695 17.0003 28.9062C17.0003 26.3025 19.5278 23.5 25.0765 23.5C26.4566 23.5037 27.8296 23.698 29.1565 24.0775C29.0303 26.18 28.2765 28.2075 27.0465 29.7175Z" fill="var(--nm-admin-brand-ink)"/></g><defs><clipPath id="nm-logo-clip"><rect width="32" height="32" fill="white" transform="translate(8 8)"/></clipPath></defs></svg>';

/** Small icons for the toast and its close button (stroke, drawn here, no icon font). */
const ICONS = {
	check: '<path d="M4 12.5l5 5L20 6.5"/>',
	x: '<path d="M6 6l12 12M18 6L6 18"/>',
	info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>',
};
export const icon = ( name, size = 16 ) => `<svg class="nm-ic" style="--nm-is:${ size }px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ ICONS[ name ] }</svg>`;

/**
 * The Get Pro button in the header: the Pro crown (Phosphor crown-simple, in the
 * Get Pro gradient, as in the Motion panel: D-59) and the label, opening the Pro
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
			<a class="nm-btn nm-pro-btn" href="${ esc( url ) }" target="_blank" rel="noopener noreferrer"><span class="nm-pro-crown" aria-hidden="true"><svg class="nm-ic" style="--nm-is:16px" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M14.4313,4.6A0.9906,0.9906,0,0,0,13.25,4.8369l-2.1044,2.2681l-2.2375,-5.0181a0.0625,0.0625,0,0,1,0,-0.0063a1,1,0,0,0,-1.8162,0a0.0625,0.0625,0,0,1,0,0.0063l-2.2375,5.0181L2.75,4.8369A1,1,0,0,0,1.0156,5.6756c0,0.0069,0,0.0131,0.0044,0.02L2.4375,12.1875a1,1,0,0,0,0.9825,0.8125H12.5806A1,1,0,0,0,13.5625,12.1875L14.98,5.6956c0,-0.0069,0,-0.0131,0.0044,-0.02A0.9906,0.9906,0,0,0,14.4313,4.6ZM12.5844,11.98l-0.0037,0.02H3.4194l-0.0037,-0.02L2,5.5l0.0088,0.01l2.625,2.8275a0.5,0.5,0,0,0,0.8237,-0.1363L8,2.5l2.5431,5.7031a0.5,0.5,0,0,0,0.8237,0.1363l2.625,-2.8275L14,5.5Z"/></svg></span>${ esc( __( 'Get Pro', 'novamotion' ) ) }<span class="screen-reader-text"> ${ esc( __( '(opens in a new tab)', 'novamotion' ) ) }</span></a>`;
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
				<h2>${ esc( __( 'NovaMotion', 'novamotion' ) ) }</h2>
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
