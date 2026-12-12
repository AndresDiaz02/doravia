#!/usr/bin/env bash
# Local Linux / Actions preparation. No remote resources, credentials, pull or deploy.
set -euo pipefail
: "${INT002_OUTPUT:?An absolute new persistent evidence directory is required}"
case "$INT002_OUTPUT" in /workspace/*-evidence/*|/tmp/int002-evidence/*|"$PWD/.ci-evidence/"*) ;; *) echo 'INT002_EVIDENCE_PATH_REQUIRED' >&2; exit 2;; esac
if [[ ${1:-} != --inside ]]; then
 command -v unshare >/dev/null
 export INT002_PARENT_NETNS="$(readlink /proc/self/ns/net)"
 exec unshare --user --map-current-user --keep-caps --net --mount --pid --fork --mount-proc "$0" --inside
fi
exec python3 scripts/int002/namespace-setup.py
