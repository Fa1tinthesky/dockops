#!/bin/sh
# Creates or updates the dockops-secrets Secret from .env. Values are read inside this shell and piped
# to kubectl, so none appears in a command line; missing ones get the same dev defaults as compose.
set -eu
val() { sed -n "s/^$1=//p" .env 2>/dev/null | tail -1; }

pg=$(val POSTGRES_PASSWORD)
hook=$(val TRACKER_WEBHOOK_SECRET)
printf 'POSTGRES_PASSWORD=%s\nTRACKER_WEBHOOK_SECRET=%s\nGEMINI_API_KEY=%s\nGEMINI_MODEL=%s\n' \
  "${pg:-dockops}" "${hook:-dockops-dev}" "$(val GEMINI_API_KEY)" "$(val GEMINI_MODEL)" |
  kubectl --context kind-dockops -n dockops create secret generic dockops-secrets \
    --from-env-file=/dev/stdin --dry-run=client -o yaml |
  kubectl --context kind-dockops -n dockops apply -f -
