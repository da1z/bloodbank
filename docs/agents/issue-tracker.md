# Bloodbank issues

Use [GitHub Issues](https://github.com/da1z/bloodbank/issues) for this project. Check the target repository before writing from a fork. Link issues by title. Never put real memories, private endpoint details or tokens in issues.

## Wayfinding operations

The [first release map](https://github.com/da1z/bloodbank/issues/1) has the `wayfinder:map` label. Decisions are native sub-issues with one of `wayfinder:research`, `wayfinder:grilling`, `wayfinder:prototype` or `wayfinder:task`. Add children with `gh issue create --parent NUMBER`. Wire dependencies after creation with `gh issue edit CHILD --add-blocked-by BLOCKER`.

List open, unassigned decisions with no open blockers in map order. Replace the map number for later efforts.

```sh
gh api --paginate repos/da1z/bloodbank/issues/1/sub_issues \
  --jq '.[] | select(.state == "open" and (.assignees | length) == 0 and .issue_dependencies_summary.blocked_by == 0) | [.title, .html_url] | @tsv'
```

Claim a decision first with `gh issue edit NUMBER --add-assignee @me`. Record the answer in a comment, close the issue and add a linked one-line summary under the map's Decisions so far. Refresh the map before editing to preserve concurrent work.

## Implementation

The [v1 backlog](https://github.com/da1z/bloodbank/issues?q=is%3Aissue%20is%3Aopen%20label%3Abloodbank-v1) is separate. Pick an unassigned `ready-for-agent` issue with no open blockers. Check the native dependencies before starting. Reserve `ready-for-human` for work requiring the owner's account or approval.
