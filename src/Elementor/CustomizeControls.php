<?php
/**
 * The Customize popover — one motion state, field by field.
 *
 * @package NovaMotion
 */

declare( strict_types = 1 );

namespace NovaMotion\Elementor;

use Elementor\Controls_Manager;

defined( 'ABSPATH' ) || exit;

/**
 * Registers the fields of one motion state behind a Customize toggle, on the
 * model of Elementor's own Transform controls.
 *
 * Used for the Entrance's starting state (`nm_c_*`); public, so an extension
 * can give a state of its own the same fields. Every field starts empty, and
 * empty means "keep the chosen effect's value" (Vocabulary::overlay()), so a
 * buyer nudges one thing without having to restate the rest. The panel script shows each field's
 * effect value as its placeholder.
 */
final class CustomizeControls {

	/**
	 * Add the toggle and its popover.
	 *
	 * Nothing may sit between the POPOVER_TOGGLE and start_popover(): Elementor
	 * finds the popover as the toggle's immediate sibling, and anything in
	 * between orphans every popover on the element.
	 *
	 * @param \Elementor\Controls_Stack $element   The control stack being built.
	 * @param string                    $toggle    Toggle control name.
	 * @param string                    $prefix    Field name prefix.
	 * @param array<string, mixed>      $condition Condition for the whole group.
	 * @param bool                      $with_clip Whether the state can clip (an entrance can).
	 * @param array<string, string>     $text      Optional `label`, `description` and `clip_label` — a state
	 *                                             an element goes TO names it differently from one it comes from.
	 */
	public static function register( $element, string $toggle, string $prefix, array $condition, bool $with_clip, array $text = array() ): void {
		$element->add_control(
			$toggle,
			array(
				'label'        => $text['label'] ?? esc_html__( 'Customize', 'novamotion' ),
				'type'         => Controls_Manager::POPOVER_TOGGLE,
				'return_value' => 'yes',
				'description'  => $text['description'] ?? esc_html__(
					'Adjust the selected effect. Choosing another effect starts again from its values; Custom starts from the one you had.',
					'novamotion'
				),
				'condition'    => $condition,
			)
		);

		$element->start_popover();

		$when = $condition + array( $toggle . '!' => '' );

		$number = static function (
			string $field,
			string $label,
			float $step,
			?float $min,
			?float $max,
			string $help = ''
		) use (
			$element,
			$prefix,
			$when
		): void {
			$args = array(
				'label'       => $label,
				'type'        => Controls_Manager::NUMBER,
				'default'     => '',
				'step'        => $step,
				'placeholder' => '',
				'condition'   => $when,
			);

			if ( null !== $min ) {
				$args['min'] = $min;
			}

			if ( null !== $max ) {
				$args['max'] = $max;
			}

			if ( '' !== $help ) {
				$args['description'] = $help;
			}

			$element->add_control( $prefix . $field, $args );
		};

		$number( 'opacity', esc_html__( 'Opacity', 'novamotion' ), 0.05, 0, 1 );
		$number( 'x', esc_html__( 'Offset X (px)', 'novamotion' ), 1, null, null );
		$number( 'y', esc_html__( 'Offset Y (px)', 'novamotion' ), 1, null, null );
		$number( 'scale', esc_html__( 'Scale', 'novamotion' ), 0.01, 0, 5 );
		$number( 'rotate', esc_html__( 'Rotate (°)', 'novamotion' ), 1, -720, 720 );
		$number( 'rotate_x', esc_html__( '3D Rotate X (°)', 'novamotion' ), 1, -720, 720 );
		$number( 'rotate_y', esc_html__( '3D Rotate Y (°)', 'novamotion' ), 1, -720, 720 );
		$number( 'skew_x', esc_html__( 'Skew X (°)', 'novamotion' ), 1, -80, 80 );
		$number( 'skew_y', esc_html__( 'Skew Y (°)', 'novamotion' ), 1, -80, 80 );
		$number( 'blur', esc_html__( 'Blur (px)', 'novamotion' ), 1, 0, 100 );

		if ( $with_clip ) {
			$element->add_control(
				$prefix . 'clip',
				array(
					'label'     => $text['clip_label'] ?? esc_html__( 'Clip From', 'novamotion' ),
					'type'      => Controls_Manager::SELECT,
					'default'   => '',
					'options'   => array(
						''         => esc_html__( 'As the effect', 'novamotion' ),
						'none'     => esc_html__( 'None', 'novamotion' ),
						'top'      => esc_html__( 'Top', 'novamotion' ),
						'bottom'   => esc_html__( 'Bottom', 'novamotion' ),
						'left'     => esc_html__( 'Left', 'novamotion' ),
						'right'    => esc_html__( 'Right', 'novamotion' ),
						'circle'   => esc_html__( 'Circle', 'novamotion' ),
						'diagonal' => esc_html__( 'Diagonal', 'novamotion' ),
					),
					'condition' => $when,
				)
			);
		}

		$element->add_control(
			$prefix . 'origin_x',
			array(
				'label'     => esc_html__( 'X Anchor Point', 'novamotion' ),
				'type'      => Controls_Manager::CHOOSE,
				'default'   => '',
				'options'   => array(
					'left'   => array(
						'title' => esc_html__( 'Left', 'novamotion' ),
						'icon'  => 'eicon-h-align-left',
					),
					'center' => array(
						'title' => esc_html__( 'Center', 'novamotion' ),
						'icon'  => 'eicon-h-align-center',
					),
					'right'  => array(
						'title' => esc_html__( 'Right', 'novamotion' ),
						'icon'  => 'eicon-h-align-right',
					),
				),
				'condition' => $when,
			)
		);

		$element->add_control(
			$prefix . 'origin_y',
			array(
				'label'     => esc_html__( 'Y Anchor Point', 'novamotion' ),
				'type'      => Controls_Manager::CHOOSE,
				'default'   => '',
				'options'   => array(
					'top'    => array(
						'title' => esc_html__( 'Top', 'novamotion' ),
						'icon'  => 'eicon-v-align-top',
					),
					'center' => array(
						'title' => esc_html__( 'Center', 'novamotion' ),
						'icon'  => 'eicon-v-align-middle',
					),
					'bottom' => array(
						'title' => esc_html__( 'Bottom', 'novamotion' ),
						'icon'  => 'eicon-v-align-bottom',
					),
				),
				'condition' => $when,
			)
		);

		$element->end_popover();
	}
}
