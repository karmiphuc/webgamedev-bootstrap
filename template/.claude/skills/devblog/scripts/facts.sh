#!/usr/bin/env bash
# The real history behind a devblog post, from git alone. Reads only, changes nothing.
# (the files of this very skill, in .claude/skills/devblog, are no posts)
# bash facts.sh [FROM] [TO]     FROM: a tag or commit; default: the last post, else the last tag, else the last 30 commits
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
to=${2:-HEAD}; git rev-parse -q --verify "$to^{commit}" >/dev/null || { echo "There is no commit or tag $to" >&2; exit 1; }
posts=$(git ls-tree -r --name-only "$to" | grep -iE '(^|/)(devblog|devlog|blog|_posts)/.*\.mdx?$' | grep -vE '(^|/)(\.[^/]+|skills|node_modules)/' | sort || true)
[ "$(git rev-parse --is-shallow-repository)" = true ] && echo "NOTE: a shallow clone. Older history is missing: git fetch --unshallow --tags"
if [ -n "${1:-}" ]; then from=$1; why="as asked"
else
  from=""; [ -n "$posts" ] && from=$(printf '%s\n' "$posts" | tr '\n' '\0' | xargs -0 git log -1 --format=%H "$to" --) && why="the last post"
  [ -z "$from" ] && from=$(git describe --tags --abbrev=0 "$to^" 2>/dev/null || true) && why="the last tag"
  [ -z "$from" ] && from=$(git rev-list -n 31 "$to" | tail -1) && why="no post and no tag: the last commits"
fi
git rev-parse -q --verify "$from^{commit}" >/dev/null || { echo "There is no commit or tag $from" >&2; exit 1; }
r="$from..$to"
echo "== Range: $(git log -1 --format='%h %ad' --date=short "$from") to $(git log -1 --format='%h %ad' --date=short "$to") ($why)"
echo "Commits: $(git rev-list --count "$r")   Changes:$(git diff --shortstat "$from" "$to")"
[ "$(git rev-list --count "$r")" = 0 ] && { echo "NOTHING NEW in this range. Give FROM and TO, or there is no story yet."; exit 0; }
echo; echo "== Commits, oldest first, with local time"; git log --reverse --format='%h %ad | %s' --date=format:'%Y-%m-%d %H:%M' "$r" | tail -60
n=$(git rev-list --count "$r"); [ "$n" -gt 60 ] && echo "(the newest 60 of $n are shown)"
echo; echo "== Most changed files"; git diff --numstat "$from" "$to" | awk -F'\t' '{print $1+$2 "\t" $3}' | sort -rn | awk 'NR<=15'
echo; echo "== Notes that changed (read these)"; git diff --name-only "$from" "$to" | grep -iE '\.mdx?$' | awk 'NR<=25' || true
echo; echo "== Pictures and films that changed"; git diff --name-only --diff-filter=AMR "$from" "$to" | grep -iE '\.(png|jpe?g|webp|gif|mp4|webm)$' | awk 'NR<=25' || true
echo; echo "== Earlier posts (read the last two or three)"; printf '%s\n' "${posts:-none}" | tail -5
