/**
 * The panel's own tooltips and help, not the browser's: one floating tip for
 * a row's "?" (its control's description) and for a button's name.
 *
 * A `title` moves to data-nm-tip as it is pointed at or focused (Alpine may
 * set it again; it moves again), and shows in the panel's tip after a moment.
 *
 * Ported from ns-framework assets/src/js/motion-editor/index.js
 * (@62ac893): the tip's markup, showHelp() / hideHelp() and the tooltip
 * listeners of build().
 */

/** The tip, once per panel. */
export const TIP = '<div id="nm-panel-tip" class="nm-panel__tip" role="tooltip" x-show="helpOn" x-text="helpText" :style="{ left: helpX + \'px\', top: helpY + \'px\' }"></div>';

/** The help state and methods, merged into the panel's component. */
export function tipMixin() {
	return {
		helpOn: false,
		helpText: '',
		helpX: 0,
		helpY: 0,

		showHelp( event, text ) {
			const r = event.currentTarget.getBoundingClientRect();
			this.helpText = text;
			this.helpX = Math.round( Math.max( 8, Math.min( r.left - 8, window.innerWidth - 248 ) ) );
			this.helpY = Math.round( r.bottom + 6 );
			this.helpOn = true;
		},
		hideHelp() {
			this.helpOn = false;
		},
	};
}

/**
 * Show a button's name in the panel's tip.
 *
 * @param {HTMLElement} root     The panel.
 * @param {() => Object} data    The panel's component.
 * @param {( fn: Function ) => void} nextTick
 */
export function watchTips( root, data, nextTick ) {
	let tipTimer = 0;
	const tipOf = ( el ) => {
		if ( el.hasAttribute( 'title' ) ) {
			const text = el.getAttribute( 'title' );
			el.removeAttribute( 'title' );
			if ( text ) el.dataset.nmTip = text;
		}
		return el.dataset.nmTip || '';
	};
	const showTip = ( el, delay ) => {
		clearTimeout( tipTimer );
		const text = tipOf( el );
		if ( ! text || el.closest( '.nm-panel__help' ) ) return;
		tipTimer = window.setTimeout( () => {
			const d = data();
			if ( ! d || ! el.isConnected || d.sel.open ) return;
			const r = el.getBoundingClientRect();
			d.helpText = text;
			d.helpX = Math.round( r.left );
			d.helpY = Math.round( r.bottom + 6 );
			d.helpOn = true;
			// Centred under what it names, once its width is known; never off screen.
			nextTick( () => {
				const tip = root.querySelector( '#nm-panel-tip' );
				const w = tip ? tip.offsetWidth : 0;
				d.helpX = Math.round( Math.max( 8, Math.min( r.left + r.width / 2 - w / 2, window.innerWidth - w - 8 ) ) );
			} );
		}, delay );
	};
	const hideTip = () => {
		clearTimeout( tipTimer );
		const d = data();
		if ( d ) d.helpOn = false;
	};
	root.addEventListener( 'pointerover', ( event ) => {
		const el = event.target.closest?.( '[title], [data-nm-tip]' );
		if ( el && root.contains( el ) ) showTip( el, 450 );
	} );
	root.addEventListener( 'pointerout', ( event ) => {
		const el = event.target.closest?.( '[title], [data-nm-tip]' );
		if ( el && ! el.contains( event.relatedTarget ) ) hideTip();
	} );
	root.addEventListener( 'focusin', ( event ) => {
		const el = event.target.closest?.( '[title], [data-nm-tip]' );
		if ( el && root.contains( el ) && el.matches( ':focus-visible' ) ) showTip( el, 250 );
	} );
	root.addEventListener( 'focusout', hideTip );
	root.addEventListener( 'pointerdown', hideTip );
}
