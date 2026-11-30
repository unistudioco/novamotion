/**
 * An element's settings as PHP reads them at render: Elementor's
 * get_settings_for_display(), from the editor's settings model.
 *
 * The model holds every control's value, defaults included, like the PHP
 * side. What PHP adds is the conditions: a control whose condition is not met
 * reads as null (Controls_Stack::get_active_settings()), so a Loop's anchor
 * point left set while the loop is Float writes nothing. Elementor's own
 * JavaScript twin of that check decides it here
 * (elementor.helpers.isActiveControl()).
 */

/**
 * @param {Object} container An Elementor container (elementor.getContainer()).
 * @param {Object} [over]    Values to read instead of the model's (a preview of settings not written).
 * @return {Object|null} Setting name => value; null when the element has no settings.
 */
export function displaySettings( container, over ) {
	const model = container?.settings;
	if ( ! model?.attributes ) return null;
	const values = over && 'object' === typeof over ? { ...model.attributes, ...over } : model.attributes;

	const controls = model.controls || {};
	const active = window.elementor?.helpers?.isActiveControl;
	const out = {};

	Object.keys( values ).forEach( ( key ) => {
		const control = controls[ key ];
		let on = true;
		if ( control && active ) {
			try {
				on = !! active.call( window.elementor.helpers, control, values, controls );
			} catch ( e ) {
				on = true;
			}
		}
		out[ key ] = on ? values[ key ] : null;
	} );

	return out;
}

/** Whether a container is an Elementor Container (the conflict rule's `$container`). */
export const isContainer = ( container ) => 'container' === container?.model?.get?.( 'elType' );
