#!/bin/sh
set -eu

BASE_PREFIX=$(printf '%s' "${BASE_PATH:-/}" | sed 's#^/*##; s#/*$##')
export BASE_PREFIX

if [ -z "$BASE_PREFIX" ]; then
  echo "BASE_PATH must name a prefix (for example /v2) so the legacy UI keeps /" >&2
  exit 1
fi

if [ ! -f "/usr/share/nginx/html/${BASE_PREFIX}/index.html" ]; then
  echo "No build at /${BASE_PREFIX}/. BASE_PATH must match the VITE_BASE_PATH it was built with." >&2
  exit 1
fi

envsubst '${BASE_PREFIX}' < /etc/nginx/templates/default.conf.template > /etc/nginx/conf.d/default.conf

# Per-environment settings the bundle cannot carry, like the legacy UI's openlmis.js.
export DEFAULT_ISSUE_REASON_ID="${DEFAULT_ISSUE_REASON_ID:-}"
export DEFAULT_RECEIVE_REASON_ID="${DEFAULT_RECEIVE_REASON_ID:-}"
: "${KIT_UNPACK_REASON_ID:=9b4b653a-f319-4a1b-bb80-8d6b4dd6cc12}"
: "${UNPACKED_FROM_KIT_REASON_ID:=0676fdea-9ba8-4e6d-ae26-bb14f0dcfecd}"
export KIT_UNPACK_REASON_ID UNPACKED_FROM_KIT_REASON_ID
export AUTH_SERVER_CLIENT_ID="${AUTH_SERVER_CLIENT_ID:-}"
export AUTH_SERVER_CLIENT_SECRET="${AUTH_SERVER_CLIENT_SECRET:-}"
export DATA_IMPORT_MAX_BYTES="${DATA_IMPORT_MAX_BYTES:-}"
export BATCH_APPROVE_SCREEN="${BATCH_APPROVE_SCREEN:-}"
export CATCHMENT_POPULATION_CALC_AUTO="${CATCHMENT_POPULATION_CALC_AUTO:-}"
export DEFAULT_QUANTITY_UNIT="${DEFAULT_QUANTITY_UNIT:-}"
export GS1_SCANNING="${GS1_SCANNING:-}"
export ONBOARDING="${ONBOARDING:-}"
export QUANTITY_UNIT_OPTION="${QUANTITY_UNIT_OPTION:-}"
export SHOW_REQUISITION_LESS_ORDER="${SHOW_REQUISITION_LESS_ORDER:-}"
export SYSTEM_SETTINGS="${SYSTEM_SETTINGS:-}"
export REPORTING_SERVICES="${REPORTING_SERVICES:-common,requisitions}"
export SUPERSET_URL="${SUPERSET_URL:-}"
export LEGACY_SUPERSET_URL="${LEGACY_SUPERSET_URL:-}"
export CONTACT_SUPPORT_URL="${CONTACT_SUPPORT_URL:-}"
export LEGACY_UI_URL="${LEGACY_UI_URL:-}"
envsubst '${CONTACT_SUPPORT_URL} ${REPORTING_SERVICES} ${SUPERSET_URL} ${LEGACY_SUPERSET_URL} ${LEGACY_UI_URL} ${DEFAULT_ISSUE_REASON_ID} ${DEFAULT_RECEIVE_REASON_ID} ${KIT_UNPACK_REASON_ID} ${UNPACKED_FROM_KIT_REASON_ID} ${AUTH_SERVER_CLIENT_ID} ${AUTH_SERVER_CLIENT_SECRET} ${DATA_IMPORT_MAX_BYTES} ${BATCH_APPROVE_SCREEN} ${CATCHMENT_POPULATION_CALC_AUTO} ${DEFAULT_QUANTITY_UNIT} ${GS1_SCANNING} ${ONBOARDING} ${QUANTITY_UNIT_OPTION} ${SHOW_REQUISITION_LESS_ORDER} ${SYSTEM_SETTINGS}' \
  < /opt/openlmis/config.json.template \
  > "/usr/share/nginx/html/${BASE_PREFIX}/config.json"

if [ "${CONSUL_REGISTRATION:-true}" = "true" ]; then
  node /opt/openlmis/registration.mjs register
  # QUIT is nginx's STOPSIGNAL, so `docker stop` deregisters rather than leave a stale route.
  trap 'node /opt/openlmis/registration.mjs deregister; nginx -s quit' TERM INT QUIT
fi

nginx -g 'daemon off;' &
wait $!
