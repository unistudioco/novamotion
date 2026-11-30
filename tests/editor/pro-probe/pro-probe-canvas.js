/**
 * NovaMotion Pro Probe — the canvas half: writes its attribute in the editor
 * canvas through `novaMotion.canvas.extend` only, the same value its PHP
 * writes on the page (pro-probe.php, `novamotion_resolve`).
 *
 * Tests only (tests/editor/run.mjs); never shipped.
 */
window.novaMotion.canvas.extend( ( container, settings ) => (
	'yes' === settings.nm_probe_on ? { 'data-nm-probe': 'amount: ' + ( Math.trunc( parseFloat( settings.nm_probe_amount ?? 5 ) ) || 0 ) + ';' } : {}
) );

window.novaMotionProbeCanvas = true;
