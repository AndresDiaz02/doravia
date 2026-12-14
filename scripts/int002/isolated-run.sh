#!/usr/bin/env bash
# Local Linux / Actions preparation. No remote resources, credentials, pull or deploy.
set -euo pipefail
: "${INT002_OUTPUT:?An absolute new persistent evidence directory is required}"
case "$INT002_OUTPUT" in /workspace/*-evidence/*|/tmp/int002-evidence/*|"$PWD/.ci-evidence/"*) ;; *) echo 'INT002_EVIDENCE_PATH_REQUIRED' >&2; exit 2;; esac
if [[ ${1:-} != --inside ]]; then
 command -v unshare >/dev/null
 export INT002_PARENT_NETNS="$(readlink /proc/self/ns/net)"
 case "${INT002_NAMESPACE_MODE:-user}" in
  user) exec unshare --user --map-current-user --keep-caps --net --mount --pid --fork --mount-proc "$0" --inside ;;
  sudo)
   # Only namespace setup runs as root. Never grant capabilities to application code.
   [[ $(id -u) != 0 && $(id -g) != 0 ]] || { echo INT002_NONROOT_CALLER_REQUIRED >&2; exit 2; }
   exec sudo -n --preserve-env=PNPM_HOME,CI,INT002_PARENT_NETNS,INT002_OUTPUT,INT002_WORK_DIR,INT002_PRIVATE_DIR,INT002_PG_BIN,INT002_STORE,INT002_VIRTUAL_STORE,INT002_BROWSER,INT002_MODE \
    /usr/bin/env PATH="$PATH" HOME="$HOME" INT002_RUN_UID="$(id -u)" INT002_RUN_GID="$(id -g)" \
    /usr/bin/unshare --net --mount --pid --fork --mount-proc /usr/bin/python3 scripts/int002/namespace-setup.py ;;
  *) echo INT002_NAMESPACE_MODE_INVALID >&2; exit 2 ;;
 esac
fi
exec python3 scripts/int002/namespace-setup.py
