#!/usr/bin/env bash
# Fail if a NovaKit identifier slipped into NovaMotion.
#
# NovaMotion is ported from NovaKit Core's motion system. Every name is
# renamed on the way in (engineer plan §3): `nk_` → `nm_` / `novamotion_`,
# `data-nk-` → `data-nm-`, `NovaKit\Core\` → `NovaMotion\`, text domain
# `novakit-core` → `novamotion`. A leftover is a real bug — a control key the
# engine never reads, a hook nobody fires, a string in the wrong text domain —
# and WordPress.org rejects two-letter prefixes. This check finds them.
#
# Usage: bin/check-prefixes.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

PATHS=()
for p in novamotion.php uninstall.php readme.txt src views assets/src tests; do
	[[ -e "$p" ]] && PATHS+=("$p")
done

# \bnk[_-] catches nk_, nk-, data-nk-, --nk- and .nk- but not "link-" or "bank_".
PATTERN='\bnk[_-]|\bNK_|NovaKit|novakit|nkCore|nkMotion'

if matches=$(grep -rnIE "$PATTERN" "${PATHS[@]}" 2>/dev/null); then
	echo "Prefix check failed — NovaKit names found (rename them, engineer plan §3):"
	echo "$matches" | sed 's/^/  /'
	exit 1
fi

echo "Prefix check: no NovaKit names in ${PATHS[*]}."
