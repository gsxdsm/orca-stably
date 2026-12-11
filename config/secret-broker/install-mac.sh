#!/bin/bash
# Installs orca-secretd on this Mac as the hidden user _orcasecrets. The owner runs this once, in their
# own terminal, with sudo; a bot never does. It asks for the 1Password service-account token with no
# echo, so the token never passes through a chat, and writes it where only _orcasecrets can read it.
#
#   sudo config/secret-broker/install-mac.sh [--repo <built orca tree>] [--owner <user>]
#        [--vault "Orca agents"] [--node <node>] [--op <op>] [--fake-vault <items.json>]
#
# Re-running it updates the code and keeps the token, approvers and audit log.
set -euo pipefail

ROOT=/Library/OrcaSecrets
LABEL=com.orca.secretd
PLIST=/Library/LaunchDaemons/$LABEL.plist
SERVICE_USER=_orcasecrets
CLIENT_GROUP=_orcasecretclients

here=$(cd "$(dirname "$0")" && pwd)
repo="$here/../.."
owner=${SUDO_USER:-}
vault="Orca agents"
node_bin=$(command -v node || true)
op_bin=$(command -v op || true)
fake=""
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) repo=$2; shift ;;
    --owner) owner=$2; shift ;;
    --vault) vault=$2; shift ;;
    --node) node_bin=$2; shift ;;
    --op) op_bin=$2; shift ;;
    --fake-vault) fake=$2; shift ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done

[ "$(id -u)" = 0 ] || { echo "Run with sudo." >&2; exit 1; }
[ "$(uname)" = Darwin ] || { echo "This installs the macOS LaunchDaemon; see the orca-ha sidecar spec for Linux." >&2; exit 1; }
[ -n "$owner" ] && id "$owner" >/dev/null 2>&1 || { echo "Name the owner with --owner." >&2; exit 1; }
out="$repo/out"
process_host="$repo/src/packages/process-host"
[ -f "$out/cli/secret-broker/orca-secretd.js" ] || { echo "No built broker in $out (run pnpm build:cli)." >&2; exit 1; }
[ -f "$process_host/dist/run-process.js" ] || { echo "No built @orca/process-host in $process_host." >&2; exit 1; }
[ -x "$node_bin" ] || { echo "No node found; pass --node." >&2; exit 1; }
if [ -z "$fake" ]; then
  [ -x "$op_bin" ] || { echo "No op found; pass --op (1Password CLI 2.30+)." >&2; exit 1; }
fi

# The group whose members may talk to the socket: the owner (and so the bots), nobody else.
if ! dscl . -read "/Groups/$CLIENT_GROUP" >/dev/null 2>&1; then
  gid=$(dscl . -list /Groups PrimaryGroupID | awk '$2>=400 && $2<500 {print $2}' | sort -n | tail -1)
  gid=$(( ${gid:-400} + 1 ))
  dscl . -create "/Groups/$CLIENT_GROUP"
  dscl . -create "/Groups/$CLIENT_GROUP" PrimaryGroupID "$gid"
  dscl . -create "/Groups/$CLIENT_GROUP" RealName "Orca secret broker clients"
fi
dseditgroup -o edit -a "$owner" -t user "$CLIENT_GROUP"
client_gid=$(dscl . -read "/Groups/$CLIENT_GROUP" PrimaryGroupID | awk '{print $2}')

if ! dscl . -read "/Users/$SERVICE_USER" >/dev/null 2>&1; then
  uid=$(dscl . -list /Users UniqueID | awk '$2>=400 && $2<500 {print $2}' | sort -n | tail -1)
  uid=$(( ${uid:-400} + 1 ))
  dscl . -create "/Users/$SERVICE_USER"
  dscl . -create "/Users/$SERVICE_USER" UniqueID "$uid"
  dscl . -create "/Users/$SERVICE_USER" PrimaryGroupID "$client_gid"
  dscl . -create "/Users/$SERVICE_USER" UserShell /usr/bin/false
  dscl . -create "/Users/$SERVICE_USER" NFSHomeDirectory "$ROOT/state"
  dscl . -create "/Users/$SERVICE_USER" RealName "Orca secret broker"
  dscl . -create "/Users/$SERVICE_USER" IsHidden 1
  dscl . -create "/Users/$SERVICE_USER" Password '*'
fi

# Code, node and op are copied into root-owned folders: the owner's Homebrew and checkout are writable
# by the bots, and the broker must never run anything they can change.
install -d -o root -g wheel -m 0755 "$ROOT" "$ROOT/lib" "$ROOT/lib/cli" "$ROOT/lib/shared"
rm -rf "$ROOT/lib/cli/secret-broker" "$ROOT/lib/shared/secrets" "$ROOT/lib/node_modules"
install -d -o root -g wheel -m 0755 "$ROOT/lib/cli/secret-broker" "$ROOT/lib/shared/secrets" \
  "$ROOT/lib/node_modules/@orca/process-host/dist"
install -o root -g wheel -m 0644 "$process_host/package.json" "$ROOT/lib/node_modules/@orca/process-host/"
install -o root -g wheel -m 0644 "$process_host"/dist/*.js "$ROOT/lib/node_modules/@orca/process-host/dist/"
install -o root -g wheel -m 0644 "$out"/cli/secret-broker/*.js "$ROOT/lib/cli/secret-broker/"
install -o root -g wheel -m 0644 "$out"/shared/secrets/*.js "$ROOT/lib/shared/secrets/"
install -o root -g wheel -m 0755 "$(realpath "$node_bin")" "$ROOT/lib/node"
[ -n "$fake" ] || install -o root -g wheel -m 0755 "$(realpath "$op_bin")" "$ROOT/lib/op"
install -o root -g wheel -m 0755 "$here/enroll-approver.sh" "$ROOT/enroll-approver.sh"
install -d -o "$SERVICE_USER" -g "$CLIENT_GROUP" -m 0700 "$ROOT/state"
install -d -o "$SERVICE_USER" -g "$CLIENT_GROUP" -m 0750 "$ROOT/run"
[ -f "$ROOT/approvers.json" ] || echo '{"approvers":[]}' > "$ROOT/approvers.json"
chown root:wheel "$ROOT/approvers.json"; chmod 0644 "$ROOT/approvers.json"

if [ -n "$fake" ]; then
  install -o "$SERVICE_USER" -g "$CLIENT_GROUP" -m 0600 "$fake" "$ROOT/state/fake-vault.json"
  backend="{\"kind\":\"fake\",\"itemsFile\":\"$ROOT/state/fake-vault.json\"}"
else
  if [ ! -s "$ROOT/state/op-token" ]; then
    printf 'Paste the 1Password service-account token (input hidden), then Enter: ' > /dev/tty
    IFS= read -rs token < /dev/tty
    printf '\n' > /dev/tty
    [ -n "$token" ] || { echo "No token given." >&2; exit 1; }
    (umask 077; printf '%s' "$token" > "$ROOT/state/op-token")
    unset token
    chown "$SERVICE_USER:$CLIENT_GROUP" "$ROOT/state/op-token"; chmod 0600 "$ROOT/state/op-token"
  fi
  backend="{\"kind\":\"op\",\"opPath\":\"$ROOT/lib/op\",\"tokenFile\":\"$ROOT/state/op-token\"}"
fi

"$ROOT/lib/node" -e '
  const [file, vault, root, backend] = process.argv.slice(1)
  require("fs").writeFileSync(file, JSON.stringify({
    socketPath: root + "/run/orca-secretd.sock", stateDir: root + "/state",
    approversFile: root + "/approvers.json", vault, backend: JSON.parse(backend)
  }, null, 2) + "\n")
' "$ROOT/config.json" "$vault" "$ROOT" "$backend"
chown root:wheel "$ROOT/config.json"; chmod 0644 "$ROOT/config.json"

cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>UserName</key><string>$SERVICE_USER</string>
  <key>GroupName</key><string>$CLIENT_GROUP</string>
  <key>ProgramArguments</key>
  <array>
    <string>$ROOT/lib/node</string>
    <string>$ROOT/lib/cli/secret-broker/orca-secretd.js</string>
    <string>--config</string>
    <string>$ROOT/config.json</string>
  </array>
  <key>Umask</key><integer>7</integer>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardErrorPath</key><string>$ROOT/state/broker.log</string>
  <key>StandardOutPath</key><string>$ROOT/state/broker.log</string>
</dict>
</plist>
PLIST
chown root:wheel "$PLIST"; chmod 0644 "$PLIST"
launchctl bootout system "$PLIST" 2>/dev/null || true
launchctl bootstrap system "$PLIST"

echo "orca-secretd is running as $SERVICE_USER; socket $ROOT/run/orca-secretd.sock."
echo "$owner must log out and back in (or restart Orca) to join $CLIENT_GROUP."
echo "Next: enrol approvers from Orca Settings > Secret access (it shows the sudo command)."
