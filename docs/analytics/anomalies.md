# November 22, 2026 GA4 investigation

The [requested three-day workflow run](https://github.com/ZSturman/ZSDynamics-V5.0/actions/runs/45291267889) included November 22. It combined November 20–23 inclusive. The [exact-day verification](https://github.com/ZSturman/ZSDynamics-V5.0/actions/runs/45292975115) isolated November 22 in GA4’s property time zone.

| Observation | Verified result |
| --- | --- |
| Better Workspace clicks vs detail-page views | GA4 recorded all **10** Better Workspace resource clicks on `/projects/better-workspace` across **two sessions**, in the same San Jose hour bucket. There were three detail-page views. Sessions can contain multiple clicks. The older tracking used the last visible section and did not distinguish exact resource surfaces, so those aggregates cannot establish each clicked control. The release records the clicked element’s own section, surface and destination category. |
| Direct attribution | All **49** sessions were `(direct) / (none)`. GA4 returned no page-view events with an external document referrer, and every counted GA4 user was counted as new that day. The canonical HTTP-to-HTTPS redirect preserved test campaign parameters. The subsequent production browser check independently recorded both an external referring host and campaign fields. This rules out a blanket loss on the canonical first-party collector path. The original acquisition channels are still unknown. GA4 also reported a LinkedIn referral on November 23, so the property can receive attributed traffic. |
| GA4 engaged sessions | **25** sessions met GA4’s engagement rule, and the exact-day query counted **six** `user_engagement` events. The original four was a distinct-session count for that event. Engagement events, engaged sessions and first-party active time measure different things. |
| Geography and viewport | 13 sessions with desktop device category recorded a tablet-width route view. A width bucket and an automation signal have different meanings. Geography, missing referrals and short visits cannot identify a bot. |
| Page views and route views | GA4 counted 54 page views and 51 portfolio route views. GA4 page views and the app’s deduplicated route event use different triggers. |

Historical GA4 aggregates remain available. Individual paths, engagement and traffic-quality classification start at the first-party rollout. No first-party evidence exists for November 22.

## Six GA4 event-scoped custom dimensions

All six definitions below were registered on December 11, 2026 in the
zacharysturman.com property **453629949** (account **324710512**, web measurement
ID `G-DGWTLKCFD9`). An existing signed-in administrator performed the change.
The reporting account kept its Viewer role.

The signed-in Custom definitions list and the
[read-only verification run](https://github.com/ZSturman/ZSDynamics-V5.0/actions/runs/48914009306)
both confirmed **41 of 50** active event-scoped definitions. The workflow's
recommended list is complete and the Admin API read returned HTTP 200. GA4
reported 51 page views, 29 sessions, and the expected filter, resource and product
events in the three-day check. Automated QA continued to suppress production
traffic. The [daily report dry run](https://github.com/ZSturman/ZSDynamics-V5.0/actions/runs/48914662606) rendered both reports with first-party coverage and zero warnings. New dimension values need fresh visitor events and up to 48 hours of
processing. This run verifies registration and aggregate collection. The November 22
data cannot be backfilled with these dimensions.

| Display name | Event parameter | Description |
| --- | --- | --- |
| Product slug | `product_slug` | Stable portfolio product slug attached to product and resource events. |
| Action type | `action_type` | Type of tracked action, such as store referral, download, demo or repository click. |
| Destination category | `destination_category` | Category of the clicked destination, such as repository, store, download or website. |
| Source section | `source_section` | Tagged page section containing the clicked element. |
| Filter type | `filter_type` | Type of portfolio filter changed, such as category, tag, year or search. |
| Filter value | `filter_value` | Instrumented value of the selected portfolio filter. |

Run `gh workflow run analytics-verify.yml -f days=3 -f check_admin=true` after
processing. Expect no missing recommended dimensions. Compare the relevant
breakdowns once eligible events have occurred. The first-party collector continues
to record these event values independently. [Google Analytics guidance](https://support.google.com/analytics/answer/14240153)

Earlier read-only checks found 35 definitions on
[December 9](https://github.com/ZSturman/ZSDynamics-V5.0/actions/runs/48445248704)
and [December 10](https://github.com/ZSturman/ZSDynamics-V5.0/actions/runs/48669010849).
The previous attempt with the Viewer reporting account returned
[HTTP 403](https://github.com/ZSturman/ZSDynamics-V5.0/actions/runs/45293343552).
