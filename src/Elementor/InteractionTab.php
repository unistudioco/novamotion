<?php
/**
 * NovaMotion — the Interaction tab.
 *
 * @package NovaMotion
 */

declare( strict_types = 1 );

namespace NovaMotion\Elementor;

defined( 'ABSPATH' ) || exit;

/**
 * What an element does under the pointer: Hover or Click, Mouse Track, 3D
 * Tilt, Magnetic.
 *
 * Not ported yet (Q-015): the tab registers no controls and writes no
 * attributes. Module already opens the tab and calls both methods, so
 * extensions can add controls to it through `novamotion_register_controls`.
 */
final class InteractionTab {

	/**
	 * Add the tab's controls (the tab itself is opened by Module).
	 *
	 * @param \Elementor\Controls_Stack $element The control stack being built.
	 */
	public function register( $element ): void {
	}

	/**
	 * This tab's attributes for the element about to render, name => value.
	 *
	 * @param \Elementor\Element_Base $element  The element.
	 * @param array<string, mixed>    $settings Display settings.
	 * @param array<string, mixed>    $resolved Conflicts::resolve() for this element.
	 * @param string                  $media    Device gate ("Turn off on mobile"), or ''.
	 * @return array<string, string>
	 */
	public function apply( $element, array $settings, array $resolved, string $media ): array { // phpcs:ignore Generic.CodeAnalysis.UnusedFunctionParameter -- The signature Module calls; filled in by the tab's port.
		return array();
	}
}
