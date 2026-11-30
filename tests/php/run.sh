#!/usr/bin/env bash
# PHP tests: run each tests/php/*-test.php inside the dev site's WordPress
# (bin/dev-site.sh) with WP-CLI's `wp eval-file`.
#
# REST_REQUEST is defined first so Elementor registers its controls in full
# (with their choices and labels), as it does in the editor and when a page
# is saved; on a plain front-end request it strips them to save memory.
#
# Usage: tests/php/run.sh
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
[[ -f "$ROOT/.dev.env" ]] && source "$ROOT/.dev.env"
[[ -n "${NOVAMOTION_WP_PATH:-}" ]] || { echo "No dev site: run bin/dev-site.sh first." >&2; exit 2; }

status=0
for test in "$ROOT"/tests/php/*-test.php; do
	echo "== $(basename "$test")"
	wp --path="$NOVAMOTION_WP_PATH" --allow-root --exec='define( "REST_REQUEST", true );' eval-file "$test" || status=1
done
exit $status
