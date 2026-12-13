#!/bin/bash
# Stores the read-only Notion token the API Worker uses for missed social-post alerts.
# The token is read without echo, checked against the Social Posts data source, and sent
# only to `wrangler secret put`; it is never printed or written to disk.
set -euo pipefail
cd "$(dirname "$0")/.."
data_source="$(sed -n 's/^SOCIAL_POSTS_DATA_SOURCE_ID = "\(.*\)"/\1/p' wrangler.toml)"
[[ -n "$data_source" ]] || { echo "SOCIAL_POSTS_DATA_SOURCE_ID is missing from wrangler.toml" >&2; exit 2; }

read -r -s -p "Paste the read-only Notion integration secret: " token; echo
[[ "$token" =~ ^(ntn_|secret_) ]] || { echo "That does not look like a Notion integration secret." >&2; exit 2; }

status="$(curl -s -o /dev/null -w '%{http_code}' -X POST "https://api.notion.com/v1/data_sources/$data_source/query" \
  -H "Authorization: Bearer $token" -H "Notion-Version: 2025-09-03" -H "Content-Type: application/json" \
  --data '{"page_size":1}')"
case "$status" in
  200) echo "The integration can read the Social Posts database." ;;
  404) echo "Not shared yet: open the Social Posts database in Notion → ••• → Connections → add this integration." >&2; exit 1 ;;
  401) echo "Notion rejected the secret." >&2; exit 1 ;;
  *) echo "Unexpected Notion response: HTTP $status" >&2; exit 1 ;;
esac

printf '%s' "$token" | npx --no-install wrangler secret put SOCIAL_NOTION_TOKEN
unset token
echo "Stored. Within 15 minutes 'npx wrangler tail zacharysturman-api' shows missed_posts_check with status none or emailed."
