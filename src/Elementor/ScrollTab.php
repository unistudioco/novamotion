<?php
/**
 * NovaMotion — the Scroll tab.
 *
 * @package NovaMotion
 */

declare( strict_types = 1 );

namespace NovaMotion\Elementor;

defined( 'ABSPATH' ) || exit;

/**
 * What an element does as the page scrolls: Sticky, Velocity Skew.
 *
 * Not ported yet (Q-016): the tab registers no controls and writes no
 * attributes. Module already opens the tab and calls both methods, so
 * extensions can add controls to it through `novamotion_register_controls`.
 */
final class ScrollTab {

	/**
	 * Add the tab's controls (the tab itself is opened by Module).
	 *
	 * @param \Elementor\Controls_Stack $element   The control stack being built.
	 * @param bool                      $container Whether the element is a Container.
	 */
	public function register( $element, bool $container ): void {
	}

	/**
	 * This tab's attributes for the element about to render, name => value.
	 *
	 * @param \Elementor\Element_Base $element   The element.
	 * @param array<string, mixed>    $settings  Display settings.
	 * @param array<string, mixed>    $resolved  Conflicts::resolve() for this element.
	 * @param string                  $media     Device gate ("Turn off on mobile"), or ''.
	 * @param bool                    $container Whether the element is a Container.
	 * @return array<string, string>
	 */
	public function apply( $element, array $settings, array $resolved, string $media, bool $container ): array { // phpcs:ignore Generic.CodeAnalysis.UnusedFunctionParameter -- The signature Module calls; filled in by the tab's port.
		return array();
	}
}
