<?php
/**
 * NovaMotion — Scroll Effects: six fixed rows that move an element as the
 * page scrolls.
 *
 * @package NovaMotion
 */

declare( strict_types = 1 );

namespace NovaMotion\Elementor;

use Elementor\Controls_Manager;

defined( 'ABSPATH' ) || exit;

/**
 * Vertical, Horizontal, Transparency, Blur, Rotate and Scale — each a switch
 * that opens a popover (direction, speed or level, range), plus one
 * "Relative to" choice for the lot.
 *
 * The rows are fixed, not a repeater: the same six everywhere keeps the panel
 * and the Spec simple, and anything freer is Scroll Keyframes (NovaMotion Pro).
 *
 * Writes `data-nm-scroll`, in the `key: value;` DSL the engine reads, one
 * `row: direction speed from to` pair per active row:
 *
 *   y: up 4 0 100; fade: in 4 20 80; relative: page;
 *
 * Every number is clamped and every direction comes from an allow-list, so the
 * attribute holds nothing a control did not offer. Conflicts decides which
 * rows may run beside the element's other motion (see Conflicts).
 *
 * The stored control keys (`nm_scroll_fx`, `nm_sfx_{row}`, `_dir`, `_speed`,
 * `_from`, `_to`, `nm_sfx_relative`) are data: never rename them.
 */
final class ScrollEffects {

	/**
	 * The rows in the order they are shown and written, each with the
	 * directions it offers (the first is the default). Labels are in label()
	 * and direction_label() so the strings stay translatable.
	 *
	 * @var array<string, array<int, string>>
	 */
	public const ROWS = array(
		'y'     => array( 'up', 'down' ),
		'x'     => array( 'left', 'right' ),
		'fade'  => array( 'in', 'out', 'in-out', 'out-in' ),
		'blur'  => array( 'in', 'out', 'in-out', 'out-in' ),
		'rot'   => array( 'cw', 'ccw' ),
		'scale' => array( 'up', 'down', 'up-down', 'down-up' ),
	);

	/**
	 * Speed (or level) when a row is switched on.
	 */
	public const DEFAULT_SPEED = 4;

	/**
	 * Add the group's controls: the master switch, the six rows, Relative to.
	 *
	 * @param \Elementor\Controls_Stack $element The control stack being built.
	 */
	public function register( $element ): void {
		$element->add_control(
			'nm_scroll_fx',
			array(
				'label'        => esc_html__( 'Scroll Effects', 'novamotion' ),
				'type'         => Controls_Manager::SWITCHER,
				'return_value' => 'yes',
				'default'      => '',
				'description'  => esc_html__( 'Move, fade, blur, rotate or scale the element as the page scrolls. Effects combine freely.', 'novamotion' ),
			)
		);

		foreach ( array_keys( self::ROWS ) as $row ) {
			$this->register_row( $element, $row );
		}

		$element->add_control(
			'nm_sfx_relative',
			array(
				'label'       => esc_html__( 'Relative To', 'novamotion' ),
				'type'        => Controls_Manager::SELECT,
				'default'     => 'viewport',
				'options'     => array(
					'viewport' => esc_html__( 'Viewport', 'novamotion' ),
					'page'     => esc_html__( 'Entire page', 'novamotion' ),
				),
				'description' => esc_html__( 'Viewport measures each effect while the element crosses the screen. Entire page measures it over the whole document, for background-style drift.', 'novamotion' ),
				'condition'   => array( 'nm_scroll_fx' => 'yes' ),
			)
		);
	}

	/**
	 * One row: its switch and the popover it opens.
	 *
	 * @param \Elementor\Controls_Stack $element The control stack being built.
	 * @param string                    $row     Row key (a key of ROWS).
	 */
	private function register_row( $element, string $row ): void {
		$key = 'nm_sfx_' . $row;

		$element->add_control(
			$key,
			array(
				'label'        => self::label( $row ),
				'type'         => Controls_Manager::POPOVER_TOGGLE,
				'return_value' => 'yes',
				'condition'    => array( 'nm_scroll_fx' => 'yes' ),
			)
		);

		$element->start_popover();

		$on = array( $key => 'yes' );

		$directions = array();

		foreach ( self::ROWS[ $row ] as $direction ) {
			$directions[ $direction ] = self::direction_label( $row, $direction );
		}

		$element->add_control(
			$key . '_dir',
			array(
				'label'     => esc_html__( 'Direction', 'novamotion' ),
				'type'      => Controls_Manager::SELECT,
				'default'   => self::ROWS[ $row ][0],
				'options'   => $directions,
				'condition' => $on,
			)
		);

		$element->add_control(
			$key . '_speed',
			array(
				'label'     => in_array( $row, array( 'fade', 'blur' ), true ) ? esc_html__( 'Level', 'novamotion' ) : esc_html__( 'Speed', 'novamotion' ),
				'type'      => Controls_Manager::NUMBER,
				'default'   => self::DEFAULT_SPEED,
				'min'       => 0,
				'max'       => 10,
				'step'      => 1,
				'condition' => $on,
			)
		);

		$element->add_control(
			$key . '_from',
			array(
				'label'       => esc_html__( 'Range Start (%)', 'novamotion' ),
				'type'        => Controls_Manager::NUMBER,
				'default'     => 0,
				'min'         => 0,
				'max'         => 99,
				'step'        => 1,
				'description' => esc_html__( 'Where in the viewport the effect starts: 0 is the element entering at the bottom, 100 leaving at the top.', 'novamotion' ),
				'condition'   => $on,
			)
		);

		$element->add_control(
			$key . '_to',
			array(
				'label'     => esc_html__( 'Range End (%)', 'novamotion' ),
				'type'      => Controls_Manager::NUMBER,
				'default'   => 100,
				'min'       => 1,
				'max'       => 100,
				'step'      => 1,
				'condition' => $on,
			)
		);

		$element->end_popover();
	}

	/**
	 * A row's label.
	 *
	 * @param string $row Row key.
	 */
	public static function label( string $row ): string {
		return match ( $row ) {
			'y'     => esc_html__( 'Vertical Scroll', 'novamotion' ),
			'x'     => esc_html__( 'Horizontal Scroll', 'novamotion' ),
			'fade'  => esc_html__( 'Transparency', 'novamotion' ),
			'blur'  => esc_html__( 'Blur', 'novamotion' ),
			'rot'   => esc_html__( 'Rotate', 'novamotion' ),
			'scale' => esc_html__( 'Scale', 'novamotion' ),
			default => '',
		};
	}

	/**
	 * A direction's label, in the row's own words.
	 *
	 * @param string $row       Row key.
	 * @param string $direction Direction value.
	 */
	public static function direction_label( string $row, string $direction ): string {
		return match ( $direction ) {
			'up'       => 'scale' === $row ? esc_html__( 'Scale Up', 'novamotion' ) : esc_html__( 'Up', 'novamotion' ),
			'down'     => 'scale' === $row ? esc_html__( 'Scale Down', 'novamotion' ) : esc_html__( 'Down', 'novamotion' ),
			'up-down'  => esc_html__( 'Scale Up-Down', 'novamotion' ),
			'down-up'  => esc_html__( 'Scale Down-Up', 'novamotion' ),
			'left'     => esc_html__( 'Left', 'novamotion' ),
			'right'    => esc_html__( 'Right', 'novamotion' ),
			'in'       => esc_html__( 'Fade In', 'novamotion' ),
			'out'      => esc_html__( 'Fade Out', 'novamotion' ),
			'in-out'   => esc_html__( 'Fade In-Out', 'novamotion' ),
			'out-in'   => esc_html__( 'Fade Out-In', 'novamotion' ),
			'cw'       => esc_html__( 'Clockwise', 'novamotion' ),
			'ccw'      => esc_html__( 'Counter-clockwise', 'novamotion' ),
			default    => '',
		};
	}

	/**
	 * The rows that are switched on, cleaned: row => direction, speed, from, to.
	 *
	 * Nothing is on unless the master switch is. A direction outside the row's
	 * allow-list falls back to its default; speed is clamped to 0–10, the range
	 * to 0–100 with the start always below the end.
	 *
	 * @param array<string, mixed> $settings Display settings.
	 * @return array<string, array{dir: string, speed: string, from: int, to: int}>
	 */
	public static function rows( array $settings ): array {
		$rows = array();

		if ( 'yes' !== ( $settings['nm_scroll_fx'] ?? '' ) ) {
			return $rows;
		}

		foreach ( self::ROWS as $row => $directions ) {
			$key = 'nm_sfx_' . $row;

			if ( 'yes' !== ( $settings[ $key ] ?? '' ) ) {
				continue;
			}

			$dir   = $settings[ $key . '_dir' ] ?? '';
			$speed = $settings[ $key . '_speed' ] ?? '';
			$from  = $settings[ $key . '_from' ] ?? '';
			$to    = $settings[ $key . '_to' ] ?? '';

			$from = self::clamp_int( $from, 0, 0, 99 );
			$to   = self::clamp_int( $to, 100, 1, 100 );

			if ( $to <= $from ) {
				$to = $from + 1;
			}

			$rows[ $row ] = array(
				'dir'   => is_string( $dir ) && in_array( $dir, $directions, true ) ? $dir : $directions[0],
				'speed' => Vocabulary::number( is_numeric( $speed ) ? max( 0.0, min( 10.0, (float) $speed ) ) : (float) self::DEFAULT_SPEED ),
				'from'  => $from,
				'to'    => $to,
			);
		}

		return $rows;
	}

	/**
	 * The motion properties the switched-on rows drive — what Conflicts ranks.
	 *
	 * @param array<string, mixed> $settings Display settings.
	 * @return array<int, string>
	 */
	public static function props( array $settings ): array {
		$props = array();

		foreach ( array_keys( self::rows( $settings ) ) as $row ) {
			$props[] = Vocabulary::SCROLL_FX[ $row ];
		}

		return array_values( array_unique( $props ) );
	}

	/**
	 * The `data-nm-scroll` value, or '' when no row runs.
	 *
	 * A row whose property a higher layer holds (`skip`, from Conflicts) is
	 * left out; the others still play.
	 *
	 * @param array<string, mixed> $settings Display settings.
	 * @param array<string, mixed> $resolved Conflicts::resolve() for this element.
	 */
	public static function value( array $settings, array $resolved ): string {
		$off  = (array) ( $resolved['off'] ?? array() );
		$lost = (array) ( $resolved['skip']['scroll_fx'] ?? array() );

		if ( ! empty( $off['scroll_fx'] ) ) {
			return '';
		}

		$parts = array();

		foreach ( self::rows( $settings ) as $row => $values ) {
			if ( in_array( Vocabulary::SCROLL_FX[ $row ], $lost, true ) ) {
				continue;
			}

			$parts[] = $row . ': ' . $values['dir'] . ' ' . $values['speed'] . ' ' . $values['from'] . ' ' . $values['to'];
		}

		if ( array() === $parts ) {
			return '';
		}

		if ( 'page' === ( $settings['nm_sfx_relative'] ?? '' ) ) {
			$parts[] = 'relative: page';
		}

		return Dsl::join( $parts );
	}

	/**
	 * A control value as a whole number inside a range; the fallback when it
	 * is not a number.
	 *
	 * @param mixed $value    Raw value.
	 * @param int   $fallback Value for anything that is not numeric.
	 * @param int   $min      Lowest allowed.
	 * @param int   $max      Highest allowed.
	 */
	private static function clamp_int( mixed $value, int $fallback, int $min, int $max ): int {
		$number = is_numeric( $value ) ? (int) round( (float) $value ) : $fallback;

		return max( $min, min( $max, $number ) );
	}
}
