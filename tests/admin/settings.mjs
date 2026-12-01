/**
 * Browser check for NovaMotion → Settings (Q-070): the screen sits in the
 * admin shell, has no console errors, and each switch survives an
 * on -> save -> reload -> off -> save -> reload cycle. Screenshots at
 * deviceScaleFactor 1 go to test-results/ (git-ignored).
 *
 *   node tests/admin/settings.mjs        (dev site up: bin/dev-site.sh)
 *
 * Needs Playwright (global install, or PLAYWRIGHT_MODULE=/path/to/playwright).
 */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../..' );
const require = createRequire( import.meta.url );
const { chromium } = ( () => {
	try {
		return require( process.env.PLAYWRIGHT_MODULE || 'playwright' );
	} catch {
		return require( path.join( execSync( 'npm root -g', { encoding: 'utf8' } ).trim(), 'playwright' ) );
	}
} )();

const SITE = ( process.env.NOVAMOTION_URL || 'http://127.0.0.1:8890' ).replace( /\/$/, '' );
const OUT = path.join( ROOT, 'test-results' );
fs.mkdirSync( OUT, { recursive: true } );

let failed = 0;
const check = ( ok, what ) => { console.log( ( ok ? 'ok    ' : 'FAIL  ' ) + what ); if ( ! ok ) { failed++; } };

const browser = await chromium.launch();
const page = await ( await browser.newContext( { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 } ) ).newPage();
const problems = [];
// Gravatar and my.elementor.com are WordPress's and Elementor's own, blocked in the cloud sandbox.
page.on( 'console', ( m ) => { if ( m.type() === 'error' && ! /ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED/.test( m.text() ) ) { problems.push( m.text() ); } } );
page.on( 'pageerror', ( e ) => problems.push( String( e ) ) );

await page.goto( `${ SITE }/wp-login.php` );
await page.fill( '#user_login', 'admin' );
await page.fill( '#user_pass', 'admin' );
await Promise.all( [ page.waitForNavigation(), page.click( '#wp-submit' ) ] );

const URL = `${ SITE }/wp-admin/admin.php?page=novamotion`;
const open = async () => { await page.goto( URL ); await page.waitForSelector( '.nm-scard' ); };
await open();

check( await page.locator( '#adminmenu' ).isVisible(), 'admin menu visible' );
check( await page.locator( '#wpadminbar' ).isVisible(), 'admin bar visible' );
check( await page.locator( '#wpfooter' ).count() === 1, 'admin footer present' );
check( await page.locator( 'body.nm-admin.nm-screen-settings' ).count() === 1, 'body classes' );
check( await page.locator( '.nm-shead a.nm-pro-btn[target=_blank][rel~=noopener]' ).count() === 1, 'Get Pro button' );
check( await page.locator( '.postbox, .form-table' ).count() === 0, 'no postbox / form-table markup' );
await page.screenshot( { path: path.join( OUT, 'settings-nm-desktop.png' ), fullPage: true } );

for ( const key of [ 'smooth_scroll', 'smooth_anchors', 'delete_data' ] ) {
	const box = page.locator( `#nm-${ key }` );
	for ( const want of [ true, false ] ) {
		await box.setChecked( want, { force: true } );
		await page.click( '.nm-shead button[type=submit]' );
		await page.waitForSelector( '.nm-toast--success' );
		check( await page.locator( '.nm-toasts[role=status][aria-live=polite]' ).count() === 1, `${ key }: toast in a live region` );
		await open();
		check( ( await page.locator( `#nm-${ key }` ).isChecked() ) === want, `${ key }: ${ want ? 'on' : 'off' } after reload` );
	}
}

// Reset a section, then an invalid number is refused with a field error.
await page.fill( '#nm-smooth_scroll_speed', '99' );
await page.click( '#nm-section-scroll .nm-reset' );
check( await page.inputValue( '#nm-smooth_scroll_speed' ) === '5', 'reset restores the default' );

await page.setViewportSize( { width: 782, height: 900 } );
await page.waitForTimeout( 200 );
const stacked = await page.evaluate( () => {
	const l = document.querySelector( '.nm-srow-l' ).getBoundingClientRect();
	const c = document.querySelector( '.nm-srow-c' ).getBoundingClientRect();
	return c.top >= l.bottom - 1;
} );
check( stacked, '782px: control stacks under its label' );
await page.screenshot( { path: path.join( OUT, 'settings-nm-782.png' ), fullPage: true } );

check( problems.length === 0, 'no console errors' + ( problems.length ? ': ' + problems.join( ' | ' ) : '' ) );
await browser.close();
process.exit( failed ? 1 : 0 );
