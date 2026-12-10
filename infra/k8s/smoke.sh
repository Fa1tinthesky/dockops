#!/bin/sh
# Smoke test of the kind deployment: the app answers, then one web pod is replaced while requests keep
# coming. With two replicas, readiness probes and the preStop pause, none of them should fail.
set -eu
k="kubectl --context kind-dockops -n dockops"
url="${URL:-http://localhost:8000}"

curl -fsS "$url/readyz" && echo
curl -fsS -o /dev/null "$url/api/v1/orders?limit=1" && echo "orders API answers"

pod=$($k get pod -l app=web -o name | head -1)
$k delete "$pod" --wait=false
total=60
fails=0
i=0
while [ "$i" -lt "$total" ]; do
  curl -fsS -o /dev/null --max-time 2 "$url/readyz" || fails=$((fails + 1))
  i=$((i + 1))
  sleep 0.25
done
$k rollout status deploy/web --timeout=120s
echo "$fails of $total requests failed while $pod was replaced"
[ "$fails" -eq 0 ]
