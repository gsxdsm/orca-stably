#!/bin/bash
# Adds or removes an approver key for orca-secretd. Run by the owner with sudo; the list is root-owned,
# so neither the bots nor the broker itself can add a key.
#
#   sudo /Library/OrcaSecrets/enroll-approver.sh add --id <id> --name <name> --kind host|phone --key <base64>
#   sudo /Library/OrcaSecrets/enroll-approver.sh remove --id <id>
#   /Library/OrcaSecrets/enroll-approver.sh list
set -euo pipefail
ROOT=/Library/OrcaSecrets
action=${1:-list}; shift || true
id="" name="" kind="" key=""
while [ $# -gt 0 ]; do
  case "$1" in
    --id) id=$2; shift ;;
    --name) name=$2; shift ;;
    --kind) kind=$2; shift ;;
    --key) key=$2; shift ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done
if [ "$action" != list ]; then
  [ "$(id -u)" = 0 ] || { echo "Run with sudo." >&2; exit 1; }
fi
"$ROOT/lib/node" -e '
  const fs = require("fs")
  const [file, action, id, name, kind, key] = process.argv.slice(1)
  const list = JSON.parse(fs.readFileSync(file, "utf8")).approvers ?? []
  if (action === "list") {
    for (const a of list) console.log(`${a.id}\t${a.kind}\t${a.name}`)
    process.exit(0)
  }
  if (!/^[A-Za-z0-9_.:-]{1,100}$/.test(id)) throw new Error("bad --id")
  let next = list.filter((a) => a.id !== id)
  if (action === "add") {
    if (!["host", "phone"].includes(kind)) throw new Error("--kind must be host or phone")
    if (Buffer.from(key, "base64").length !== 32) throw new Error("--key must be a base64 Ed25519 public key")
    next.push({ id, name: name || id, kind, publicKey: key })
  } else if (action !== "remove") {
    throw new Error("action must be add, remove or list")
  }
  fs.writeFileSync(file, JSON.stringify({ approvers: next }, null, 2) + "\n")
  console.log(`${action === "add" ? "Enrolled" : "Removed"} ${id}.`)
' "$ROOT/approvers.json" "$action" "$id" "$name" "$kind" "$key"
