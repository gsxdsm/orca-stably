#!/bin/bash
# Stops orca-secretd and removes it, its token, approvers and audit log. Owner only, with sudo.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run with sudo." >&2; exit 1; }
launchctl bootout system /Library/LaunchDaemons/com.orca.secretd.plist 2>/dev/null || true
rm -f /Library/LaunchDaemons/com.orca.secretd.plist
rm -rf /Library/OrcaSecrets
dscl . -delete /Users/_orcasecrets 2>/dev/null || true
dscl . -delete /Groups/_orcasecretclients 2>/dev/null || true
echo "orca-secretd removed. Revoke the service-account token in 1Password too."
