#!/usr/bin/env bash
# The real history behind a devblog post, from git alone. Reads only, changes nothing.
# bash facts.sh [FROM] [TO]     FROM: a tag or commit; default: since the newest post, else since the last tag, else the last 30 commits
set -euo pipefail
stop() { echo "$1" >&2; exit 1; }
top=$(git rev-parse --show-toplevel 2>/dev/null) || stop "This is not a git repository."
cd "$top"
g() { git -c core.quotePath=false "$@"; } # (file names with accents as they are)
commit() { git rev-parse -q --verify "$1^{commit}" 2>/dev/null || stop "There is no commit or tag $1"; }
to=${2:-HEAD}; commit "$to" >/dev/null; empty=$(git hash-object -t tree /dev/null)
shallow=$(git rev-parse --is-shallow-repository); more="Fetch the rest first (git fetch --unshallow --tags), or give FROM."
only_posts() { grep -iE '(^|/)(devblog|devlog|blog|_posts|posts)/.*\.(md|mdx|markdown)$' | grep -viE '(^|/)(\.[^/]+|skills|node_modules|tests?|__tests__|fixtures|examples?)/|(^|/)(readme|index|template|_[^/]*)\.[a-z]+$' || true; }
# The first N lines, and how many there were
first() { awk -v n="$1" 'NR<=n {print} END {if (NR>n) print "(the first " n " of " NR " are shown)"}'; }
# Written and taken back: git saw this file deleted later (a move is no deletion)
withdrawn() { g log --diff-filter=D -M --name-only --format= "$1..$to" 2>/dev/null | grep -qxF -- "$2"; }
posts=$(g ls-tree -r --name-only "$to" | only_posts | sort)
from=""; base=""
if [ -n "${1:-}" ]; then from=$(commit "$1"); why="as asked"
elif [ -n "$posts" ]; then
  # The newest commit that ADDED a post. A correction adds none, and neither does a move: the whole history is read, so that git can see where a file came from
  while IFS= read -r line; do
    case $line in @*) at=${line#@} ;; ?*) name=$(printf '%s\n' "$line" | only_posts); if [ -n "$name" ] && ! { ! grep -qxF -- "$name" <<<"$posts" && withdrawn "$at" "$name"; }; then from=$at; break; fi ;; esac
  done < <(g log --diff-filter=A -M --name-only --format=@%H "$to" 2>/dev/null)
  [ -n "$from" ] || stop "Posts exist, but not the commit that added them. $more"
  why="since the newest post: $name"
  if [ "$shallow" = true ] && grep -q "$from" "$(git rev-parse --git-path shallow)"; then stop "A shallow clone: the newest post seems to be where the history was cut off, so nobody can say what came after it. $more"; fi
elif tag=$(git describe --tags --abbrev=0 "$to^" 2>/dev/null); then from=$(commit "$tag"); why="since the tag $tag"
elif [ "$(git rev-list --count "$to")" -gt 30 ]; then from=$(git rev-list -n 31 "$to" | tail -1); why="no post and no tag: the last 30 or more commits"
else why="no post and no tag: the whole history"; fi
note=""
if [ -n "$from" ] && ! git merge-base --is-ancestor "$from" "$to"; then
  apart=$(git merge-base "$from" "$to" 2>/dev/null) || stop "$1 and $to have no common history."
  note="NOTE: $1 is not an ancestor of $to. Counted from where they parted: $(git log -1 --format='%h %ad' --date=short "$apart")"; from=$apart
fi
if [ -n "$from" ]; then range="$from..$to"; base=$from; else range=$to; base=$empty; fi
n=$(git rev-list --count "$range")
echo "== Range: up to $(git log -1 --format='%h %ad' --date=short "$to"), $n commits, $why"
if [ -n "$note" ]; then echo "$note"; fi
open=$(g status --porcelain | wc -l | tr -d ' '); if [ "$to" = HEAD ] && [ "$open" != 0 ]; then echo "NOTE: files changed here and not committed: $open. They are not in these facts"; fi
if [ "$shallow" = true ]; then echo "NOTE: a shallow clone. Older commits and tags may be missing: git fetch --unshallow --tags"; fi
if [ "$n" = 0 ]; then echo "NOTHING NEW in this range. Give FROM and TO, or there is no story yet."; exit 0; fi
echo "Commits: $n   Changes:$(git diff --shortstat "$base" "$to")"
echo; echo "== Commits, oldest first. Time as the author's machine had it, with its zone: +0000 is often a server, not a person"
git log --reverse --format='%h %ad | %s' --date=format:'%Y-%m-%d %H:%M %z' "$range" | tail -60
if [ "$n" -gt 60 ]; then echo "(the newest 60 of $n are shown)"; fi
echo; echo "== Most changed files"; g diff --numstat "$base" "$to" | awk -F'\t' '{print $1+$2 "\t" $3}' | sort -rn | first 15
echo; echo "== Notes that changed (read these)"; g diff --name-only "$base" "$to" | grep -iE '\.(md|mdx|markdown)$' | first 25 || true
echo; echo "== Pictures and films that changed"; g diff --name-only --diff-filter=AMR "$base" "$to" | grep -iE '\.(png|jpe?g|webp|gif|mp4|webm)$' | first 25 || true
echo; echo "== Earlier posts (read the last two or three)"; printf '%s\n' "${posts:-none}" | tail -5
