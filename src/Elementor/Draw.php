<?php
/**
 * NovaMotion — SVG Draw: outline shapes drawn in (or out) by their stroke.
 *
 * @package NovaMotion
 */

declare( strict_types = 1 );

namespace NovaMotion\Elementor;

use Elementor\Controls_Manager;
use NovaMotion\Spec\Clean;
use NovaMotion\Support\Easing;

defined( 'ABSPATH' ) || exit;

/**
 * One switch opens Start, Direction, Duration, Delay, Easing, Stagger, Fill,
 * Play Once and a Target Selector.
 *
 * Written as `data-nm-draw`, in the flat `key: value;` DSL the engine reads
 * with parseModuleAttr():
 *
 *   start: view; dir: in; dur: 1.5; delay: 0; ease: smooth; stagger: 0.1; fill: fade; once: 1; target: .logo path;
 *
 * Every key but `target` is always written, so the engine never needs to know
 * a default. `target` is left out when empty (every shape in the element).
 * Values hold no `;`, quote or brace; `ease` is one of NovaMotion's easing
 * words, which the motion kit resolves itself. Unknown keys are ignored by the
 * engine: NovaMotion Pro adds its own (`scrub:`) through `novamotion_resolve`
 * and, with Pro off, the SVG simply stays fully drawn.
 *
 * What can be drawn (verified against Elementor 4.4.2 on the dev site, Q-071a):
 *   - Icon widget with an uploaded SVG: prints the file inline as `<svg>`
 *     inside `.elementor-icon` (Icons_Manager::render_uploaded_svg_icon()), so
 *     its shapes can be drawn.
 *   - Image widget: always prints `<img src="….svg">`; the browser gives page
 *     script no access to an SVG loaded that way, so it cannot be drawn.
 *   - HTML widget (and a container): an inline `<svg>` in the saved content
 *     stays in the stored data and in the rendered page unchanged, so it can
 *     be drawn, directly or through a Target Selector on a container.
 *     (Not checked: a user without `unfiltered_html`, whose HTML WordPress
 *     filters on save.)
 *
 * Draw owns `stroke-dasharray`, `stroke-dashoffset` and `fill-opacity` on the
 * element's SHAPES only, so it takes no row in Conflicts: it clashes with none
 * of the transform, opacity or filter layers on the element itself.
 *
 * The stored control keys (`nm_draw`, `nm_draw_start`, `_dir`, `_duration`,
 * `_delay`, `_ease`, `_stagger`, `_fill`, `_once`, `_target`) are data: never
 * rename them.
 */
final class Draw {

	/**
	 * When the draw starts: in view (default) or on page load.
	 *
	 * @var array<int, string>
	 */
	public const STARTS = array( 'view', 'load' );

	/**
	 * Directions: draw in, draw out, or in then out.
	 *
	 * @var array<int, string>
	 */
	public const DIRS = array( 'in', 'out', 'in-out' );

	/**
	 * Fill: none (stroke only) or fade the fill in after the draw.
	 *
	 * @var array<int, string>
	 */
	public const FILLS = array( 'none', 'fade' );

	/**
	 * The easings Draw offers (a subset of Support\Easing); the first is the default.
	 *
	 * @var array<int, string>
	 */
	public const EASINGS = array( 'smooth', 'in-out', 'expo', 'sharp', 'overshoot', 'elastic', 'bounce', 'linear' );

	/**
	 * Duration in seconds: default, lowest, highest.
	 */
	public const DURATION = array(
		'default' => 1.5,
		'min'     => 0.1,
		'max'     => 10.0,
	);

	/**
	 * Delay in seconds: lowest, highest.
	 */
	public const DELAY = array(
		'min' => 0.0,
		'max' => 10.0,
	);

	/**
	 * Seconds between paths: 0 is off, highest.
	 */
	public const STAGGER = array(
		'min' => 0.0,
		'max' => 2.0,
	);

	/**
	 * Most characters a Target Selector keeps.
	 */
	public const TARGET_MAX = 120;

	/**
	 * The shapes Draw can outline: what an empty Target Selector means, and
	 * what Site\SiteMotion holds (path, line, circle, rect, polyline,
	 * polygon, ellipse).
	 *
	 * @var array<int, string>
	 */
	public const SHAPES = array( 'path', 'line', 'circle', 'rect', 'polyline', 'polygon', 'ellipse' );

	/**
	 * Add the group's controls to the Entrance tab, after the Entrance's own.
	 *
	 * @param \Elementor\Controls_Stack $element The control stack being built.
	 */
	public function register( $element ): void {
		$on = array( 'nm_draw' => 'yes' );

		$element->add_control(
			'nm_draw',
			array(
				'label'        => esc_html__( 'SVG Draw', 'novamotion' ),
				'type'         => Controls_Manager::SWITCHER,
				'return_value' => 'yes',
				'default'      => '',
				'separator'    => 'before',
				'description'  => esc_html__( 'Draw the outlines of an inline SVG in or out, on page load or when it scrolls into view.', 'novamotion' ),
			)
		);

		$element->add_control(
			'nm_draw_start',
			array(
				'label'     => esc_html__( 'Start', 'novamotion' ),
				'type'      => Controls_Manager::SELECT,
				'default'   => self::STARTS[0],
				'options'   => array(
					'view' => esc_html__( 'When in view', 'novamotion' ),
					'load' => esc_html__( 'On page load', 'novamotion' ),
				),
				'condition' => $on,
			)
		);

		$element->add_control(
			'nm_draw_dir',
			array(
				'label'     => esc_html__( 'Direction', 'novamotion' ),
				'type'      => Controls_Manager::SELECT,
				'default'   => self::DIRS[0],
				'options'   => array(
					'in'     => esc_html__( 'Draw in', 'novamotion' ),
					'out'    => esc_html__( 'Draw out', 'novamotion' ),
					'in-out' => esc_html__( 'In-out (draws in, then out)', 'novamotion' ),
				),
				'condition' => $on,
			)
		);

		$element->add_control(
			'nm_draw_duration',
			array(
				'label'     => esc_html__( 'Draw Duration (s)', 'novamotion' ),
				'type'      => Controls_Manager::NUMBER,
				'default'   => self::DURATION['default'],
				'min'       => self::DURATION['min'],
				'max'       => self::DURATION['max'],
				'step'      => 0.1,
				'condition' => $on,
			)
		);

		$element->add_control(
			'nm_draw_delay',
			array(
				'label'     => esc_html__( 'Draw Delay (s)', 'novamotion' ),
				'type'      => Controls_Manager::NUMBER,
				'default'   => 0,
				'min'       => self::DELAY['min'],
				'max'       => self::DELAY['max'],
				'step'      => 0.05,
				'condition' => $on,
			)
		);

		$element->add_control(
			'nm_draw_ease',
			array(
				'label'     => esc_html__( 'Draw Easing', 'novamotion' ),
				'type'      => Controls_Manager::SELECT,
				'default'   => self::EASINGS[0],
				'options'   => array_intersect_key( Easing::options(), array_flip( self::EASINGS ) ),
				'condition' => $on,
			)
		);

		$element->add_control(
			'nm_draw_stagger',
			array(
				'label'       => esc_html__( 'Stagger Paths (s)', 'novamotion' ),
				'type'        => Controls_Manager::NUMBER,
				'default'     => 0,
				'min'         => self::STAGGER['min'],
				'max'         => self::STAGGER['max'],
				'step'        => 0.01,
				'description' => esc_html__( 'Seconds between one path and the next. 0 draws them all together.', 'novamotion' ),
				'condition'   => $on,
			)
		);

		$element->add_control(
			'nm_draw_fill',
			array(
				'label'       => esc_html__( 'Fill', 'novamotion' ),
				'type'        => Controls_Manager::SELECT,
				'default'     => self::FILLS[0],
				'options'     => array(
					'none' => esc_html__( 'Stroke only', 'novamotion' ),
					'fade' => esc_html__( 'Fade the fill in after drawing', 'novamotion' ),
				),
				'description' => esc_html__( 'Only shapes with a stroke are drawn; fill-only artwork has no outline to draw.', 'novamotion' ),
				'condition'   => $on,
			)
		);

		$element->add_control(
			'nm_draw_once',
			array(
				'label'        => esc_html__( 'Play Once', 'novamotion' ),
				'type'         => Controls_Manager::SWITCHER,
				'return_value' => 'yes',
				'default'      => 'yes',
				'description'  => esc_html__( 'Off draws it again every time it enters the screen.', 'novamotion' ),
				'condition'    => $on,
			)
		);

		$element->add_control(
			'nm_draw_target',
			array(
				'label'       => esc_html__( 'Target Selector', 'novamotion' ),
				'type'        => Controls_Manager::TEXT,
				'default'     => '',
				'placeholder' => '.logo path',
				'description' => esc_html__( 'CSS selector for the shapes inside this element. Empty draws every shape in it.', 'novamotion' ),
				'ai'          => array( 'active' => false ),
				'condition'   => $on,
			)
		);

		$element->add_control(
			'nm_draw_note',
			array(
				'type'            => Controls_Manager::RAW_HTML,
				'raw'             => esc_html__(
					'Only an inline SVG can be drawn. An SVG loaded as an image (the Image widget, a background) is not touched. Use the Icon widget with Upload SVG, or paste the SVG code into an HTML widget.',
					'novamotion'
				),
				'content_classes' => 'elementor-panel-alert elementor-panel-alert-info',
				'condition'       => $on,
			)
		);
	}

	/**
	 * The attribute Draw writes for an element: `data-nm-draw`, or nothing
	 * while the switch is off.
	 *
	 * @param array<string, mixed> $settings Display settings.
	 * @param string               $media    The device gate ('' for none).
	 * @return array<string, string>
	 */
	public function apply( array $settings, string $media ): array {
		$value = self::value( $settings );

		return '' === $value ? array() : array( 'data-nm-draw' => Dsl::with_media( $value, $media ) );
	}

	/**
	 * The `data-nm-draw` value, or '' while the switch is off.
	 *
	 * @param array<string, mixed> $settings Display settings.
	 */
	public static function value( array $settings ): string {
		$values = self::values( $settings );

		if ( null === $values ) {
			return '';
		}

		$parts = array(
			'start: ' . $values['start'],
			'dir: ' . $values['dir'],
			'dur: ' . Vocabulary::number( $values['duration'] ),
			'delay: ' . Vocabulary::number( $values['delay'] ),
			'ease: ' . $values['ease'],
			'stagger: ' . Vocabulary::number( $values['stagger'] ),
			'fill: ' . $values['fill'],
			'once: ' . ( $values['once'] ? '1' : '0' ),
		);

		if ( '' !== $values['target'] ) {
			$parts[] = 'target: ' . $values['target'];
		}

		return Dsl::join( $parts );
	}

	/**
	 * The settings, cleaned: numbers clamped, choices allow-listed, the
	 * selector sanitised. Null while the master switch is off.
	 *
	 * @param array<string, mixed> $settings Display settings.
	 * @return array{start: string, dir: string, duration: float, delay: float, ease: string, stagger: float, fill: string, once: bool, target: string}|null
	 */
	public static function values( array $settings ): ?array {
		if ( 'yes' !== ( $settings['nm_draw'] ?? '' ) ) {
			return null;
		}

		return array(
			'start'    => self::choice( $settings['nm_draw_start'] ?? '', self::STARTS ),
			'dir'      => self::choice( $settings['nm_draw_dir'] ?? '', self::DIRS ),
			'duration' => self::clamp( $settings['nm_draw_duration'] ?? '', self::DURATION['default'], self::DURATION['min'], self::DURATION['max'] ),
			'delay'    => self::clamp( $settings['nm_draw_delay'] ?? '', 0.0, self::DELAY['min'], self::DELAY['max'] ),
			'ease'     => self::choice( $settings['nm_draw_ease'] ?? '', self::EASINGS ),
			'stagger'  => self::clamp( $settings['nm_draw_stagger'] ?? '', 0.0, self::STAGGER['min'], self::STAGGER['max'] ),
			'fill'     => self::choice( $settings['nm_draw_fill'] ?? '', self::FILLS ),
			// An unset switch is on (the control's default); an unchecked one stores ''.
			'once'     => 'yes' === ( $settings['nm_draw_once'] ?? 'yes' ),
			'target'   => self::target( $settings['nm_draw_target'] ?? '' ),
		);
	}

	/**
	 * A Target Selector made safe for the attribute: tags, quotes, semicolons,
	 * braces, backslashes and control characters removed, spaces collapsed,
	 * at most 120 characters. The same cleaner as the Spec's `selector` type,
	 * so a pasted or saved selector reads the same everywhere.
	 *
	 * @param mixed $value Raw control value.
	 */
	public static function target( mixed $value ): string {
		return is_string( $value ) ? Clean::selector( $value, self::TARGET_MAX ) : '';
	}

	/**
	 * What the editor's twins read: every choice and limit.
	 *
	 * @return array<string, mixed>
	 */
	public static function export(): array {
		return array(
			'starts'   => self::STARTS,
			'dirs'     => self::DIRS,
			'fills'    => self::FILLS,
			'easings'  => self::EASINGS,
			'duration' => self::DURATION,
			'delay'    => self::DELAY,
			'stagger'  => self::STAGGER,
			'target'   => array( 'max' => self::TARGET_MAX ),
			'shapes'   => self::SHAPES,
		);
	}

	/**
	 * A value from an allow-list; the list's first entry (the default) when
	 * it is not on it.
	 *
	 * @param mixed             $value   Raw value.
	 * @param array<int,string> $allowed The choices.
	 */
	private static function choice( mixed $value, array $allowed ): string {
		return is_string( $value ) && in_array( $value, $allowed, true ) ? $value : $allowed[0];
	}

	/**
	 * A number inside a range; the fallback when it is not a number.
	 *
	 * @param mixed $value    Raw value.
	 * @param float $fallback Value for anything that is not numeric.
	 * @param float $min      Lowest allowed.
	 * @param float $max      Highest allowed.
	 */
	private static function clamp( mixed $value, float $fallback, float $min, float $max ): float {
		$number = is_numeric( $value ) ? (float) $value : $fallback;

		return is_finite( $number ) ? max( $min, min( $max, $number ) ) : $fallback;
	}
}
