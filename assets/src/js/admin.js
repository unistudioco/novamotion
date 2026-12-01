/**
 * NovaMotion → Settings in wp-admin: Alpine holds the values; Save sends the
 * whole object to POST novamotion/v1/settings, which checks each value and
 * answers with every problem by field (Rest\SettingsController).
 *
 * The screen renders inside the normal wp-admin shell (Admin\SettingsPage
 * prints `.wrap` and the mount point); its styles are scoped under `.nm-admin`
 * (css/admin.css).
 */
import '../css/admin.css';
import Alpine from 'alpinejs';
import { __ } from './lib/i18n.js';
import { saveSettings } from './admin/api.js';
import { view, icon, SECTIONS } from './admin/view.js';

const boot = window.novaMotionSettings || {};
const copy = ( v ) => JSON.parse( JSON.stringify( v ) );

/** A number the user typed, as a number; anything else goes as typed so the server can refuse it. */
const asNumber = ( v ) => ( typeof v === 'string' && v.trim() !== '' && Number.isFinite( Number( v ) ) ? Number( v ) : v );

Alpine.data( 'nmSettings', () => ( {
	values: copy( boot.settings || {} ),
	defaults: copy( boot.defaults || {} ),
	saving: false,
	// { kind: 'success' | 'error' | 'info', text, details: [] } or null.
	notice: null,
	errors: {},
	timer: 0,

	/** Show a toast. Success and info go away on their own; an error stays until dismissed. */
	show( notice ) {
		window.clearTimeout( this.timer );
		this.notice = notice;
		if ( notice && notice.kind !== 'error' ) {
			this.timer = window.setTimeout( () => { this.notice = null; }, 6000 );
		}
	},

	noticeIcon() {
		const kind = this.notice ? this.notice.kind : '';
		return icon( kind === 'success' ? 'check' : ( kind === 'error' ? 'x' : 'info' ) );
	},

	/** What goes to the server: every setting, booleans always explicit. */
	payload() {
		const out = {};
		for ( const key of Object.keys( this.defaults ) ) {
			const rule = ( boot.schema || {} )[ key ] || {};
			const value = this.values[ key ];
			if ( rule.type === 'bool' ) {
				out[ key ] = value === true || value === 'true' || value === 1 || value === '1';
			} else if ( rule.type === 'int' ) {
				out[ key ] = asNumber( value );
			} else if ( rule.type === 'int_or_empty' ) {
				out[ key ] = value === null || value === '' ? '' : asNumber( value );
			} else {
				out[ key ] = value;
			}
		}
		return out;
	},

	async save() {
		if ( this.saving ) {
			return;
		}
		this.saving = true;
		this.errors = {};
		this.show( null );
		const sent = this.payload();
		try {
			const stored = await saveSettings( sent );
			this.values = copy( stored );
			const adjusted = Object.keys( sent ).some( ( key ) => sent[ key ] !== stored[ key ] );
			this.show( {
				kind: 'success',
				text: adjusted
					? __( 'Settings saved. A number outside its range was set to the nearest allowed value.', 'novamotion' )
					: __( 'Settings saved.', 'novamotion' ),
				details: [],
			} );
		} catch ( e ) {
			this.errors = e.fields || {};
			this.show( {
				kind: 'error',
				text: __( 'The settings were not saved. The stored settings are unchanged.', 'novamotion' ),
				// WordPress's own "Invalid parameter(s)" line adds nothing to the field messages.
				details: [ ...new Set( ( Object.keys( this.errors ).length ? Object.values( this.errors ) : [ e.message ] ).filter( Boolean ) ) ],
			} );
		} finally {
			this.saving = false;
		}
	},

	/** Put one section's fields back to their defaults (saved with Save). */
	reset( id ) {
		const section = SECTIONS.find( ( s ) => s.id === id );
		for ( const key of section ? section.keys : [] ) {
			this.values[ key ] = copy( this.defaults[ key ] );
			delete this.errors[ key ];
		}
		this.show( { kind: 'info', text: __( 'Defaults restored for this section. Save changes to apply them.', 'novamotion' ), details: [] } );
	},
} ) );

const root = document.getElementById( 'nm-settings-root' );
if ( root ) {
	root.innerHTML = view();
	window.Alpine = Alpine;
	Alpine.start();
}
