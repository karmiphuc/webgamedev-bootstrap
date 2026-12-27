#!/usr/bin/env bash
# Cases for template/.claude/skills/devblog/scripts/facts.sh. Called by selftest.mjs; ends with an error when one fails.
# bash scripts/devblog-facts.test.sh FACTS WORKDIR (WORKDIR is emptied)
set -u; bad=0; export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@example.com GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@example.com
F=$1; T=$2; rm -rf "$T"; mkdir -p "$T"; ok(){ if eval "$2"; then echo "ok     $1"; else echo "FAULT  $1"; bad=1; fi; }
new(){ mkdir -p "$T/$1"; cd "$T/$1"; git init -q -b main; }; c(){ git add -A; git commit -qm "$1"; }
new accents; mkdir -p docs/devblog; echo a>docs/devblog/2026-01-01-old.md; c old; echo b>b; c work1; echo c>docs/devblog/2026-02-01-bài-viết.md; c "new post"; echo d>"ghi chú é.md"; echo e>ảnh.png; c work2; o=$(bash $F)
ok "a post with accents is seen" 'grep -q "bài-viết" <<<"$o" && grep -q "Commits: 1 " <<<"$o"'; ok "notes and pictures with accents are seen" 'grep -q "^ghi chú é.md" <<<"$o" && grep -q "^ảnh.png" <<<"$o"'
new typo; mkdir -p docs/devblog; echo a>docs/devblog/p.md; c post; echo b>b; c "real work"; echo a2>docs/devblog/p.md; c "typo in old post"; o=$(bash $F); ok "a typo fix is not the last post" 'grep -q "real work" <<<"$o"'
new small; echo a>a; c one; o=$(bash $F); ok "one commit is counted" 'grep -q "Commits: 1 " <<<"$o"'; echo b>b; c two; echo c>c; c three; o=$(bash $F); ok "three commits are counted" 'grep -q "Commits: 3 " <<<"$o" && grep -q "| one" <<<"$o"'
new zone; echo a>a; GIT_AUTHOR_DATE="2026-01-01T23:47:00+07:00" c late; echo b>b; GIT_AUTHOR_DATE="2026-01-01T16:50:00+00:00" c utc; o=$(bash $F); ok "the time zone is shown" 'grep -q "23:47 +0700" <<<"$o" && grep -q "16:50 +0000" <<<"$o"'
git clone -q --depth 1 "file://$T/accents" "$T/shallow"; cd "$T/shallow"; o=$(bash $F 2>&1); ok "a shallow clone does not say nothing is new" '! grep -q "NOTHING NEW" <<<"$o" && grep -qi "shallow" <<<"$o"'
mkdir -p "$T/none"; cd "$T/none"; o=$(GIT_CEILING_DIRECTORIES="$T" bash $F 2>&1); ok "outside a repository it says so once" '! grep -q "fatal" <<<"$o" && grep -qi "not a git repository" <<<"$o"'
new empty; o=$(bash $F 2>&1); ok "no commits yet: said plainly" '! grep -q fatal <<<"$o" && grep -qi "no commit" <<<"$o"'
new tags; echo a>a; c a; git tag v1; echo b>b; c b; git tag v2; o=$(bash $F); ok "on a tag: since the tag before" 'grep -q "Commits: 1 " <<<"$o"'; cd "$T/accents"; o=$(cd docs && bash $F); ok "from a subfolder" 'grep -q "Commits: 1 " <<<"$o"'
exit $bad
