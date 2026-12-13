#!/bin/bash
# Stores the read-only Notion token the API Worker uses for missed social-post alerts.
# The token is read without echo, checked against the Social Posts data source, and sent
# only to `wrangler secret put`; it is never printed or written to disk.
set +x
set -euo pipefail
cd "$(dirname "$0")/.."
read -r -s -p "Paste the private Social Posts database link or ID: " database; echo
database="${database%%[?#]*}"
database="${database%/}"
[[ "$database" =~ ([[:xdigit:]]{32}|[[:xdigit:]]{8}(-[[:xdigit:]]{4}){3}-[[:xdigit:]]{12})$ ]] ||
  { echo "Use the link to the full-page Social Posts database." >&2; exit 2; }
database_id="${BASH_REMATCH[1]}"

read -r -s -p "Paste the read-only Notion integration secret: " token; echo
[[ "$token" =~ ^(ntn_|secret_)[[:alnum:]_-]+$ ]] || { echo "That does not look like a Notion integration secret." >&2; exit 2; }

if ! data_source="$(printf 'Authorization: Bearer %s\n' "$token" |
  curl -fsS --max-time 15 -H @- -H "Notion-Version: 2025-09-03" "https://api.notion.com/v1/databases/$database_id" |
  node -e 'const db = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
    const id = db.data_sources?.length === 1 && db.data_sources[0].id;
    if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) process.exit(1);
    process.stdout.write(id);' 2>/dev/null)"; then
  echo "Open the full-page Social Posts database and grant the read-only connection access. The database must contain one data source." >&2
  exit 1
fi

# Pass Authorization on stdin so it is absent from curl's process arguments.
status="$(printf 'Authorization: Bearer %s\n' "$token" | curl -sS --max-time 15 -o /dev/null -w '%{http_code}' \
  -X POST "https://api.notion.com/v1/data_sources/$data_source/query" \
  -H @- -H "Notion-Version: 2025-09-03" -H "Content-Type: application/json" \
  --data '{"page_size":1,"filter":{"and":[{"property":"ready","checkbox":{"equals":true}},{"property":"posted","checkbox":{"equals":false}}]}}')"
case "$status" in
  200) echo "The integration can read the Social Posts database." ;;
  404) echo "Not shared yet: open the Social Posts database in Notion → ••• → Connections → add this integration." >&2; exit 1 ;;
  401) echo "Notion rejected the secret." >&2; exit 1 ;;
  *) echo "Unexpected Notion response: HTTP $status" >&2; exit 1 ;;
esac

printf '%s' "$data_source" | npx --no-install wrangler secret put SOCIAL_NOTION_DATA_SOURCE_ID
printf '%s' "$token" | npx --no-install wrangler secret put SOCIAL_NOTION_TOKEN
unset token
echo "Stored. Look for missed_posts_check in the Worker logs at the next 15-minute tick."
