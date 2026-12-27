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
new renamed; mkdir -p blog; seq 40 >blog/one.md; c "the post"; echo b>b; c "work before the move"; mkdir docs; git mv blog docs/devblog; c "move the folder"; echo d>d; c "work after"; o=$(bash $F 2>&1); e=$?; ok "a moved post: an answer, counted from the day it was written" '[ $e = 0 ] && grep -q "work before the move" <<<"$o" && grep -q "Commits: 3 " <<<"$o"'
new fixtures; echo a>a; c a; git tag v1; mkdir -p tests/fixtures/posts; echo x>tests/fixtures/posts/sample.md; c "a test file"; echo b>b; c b; o=$(bash $F 2>&1); ok "a post in the test files is no post" 'grep -q "since the tag v1" <<<"$o"'
new side; mkdir -p docs/devblog; echo a>a; c a; git checkout -qb s; echo p>docs/devblog/p.md; c post; git checkout -q main; echo m>m; c "main work"; git merge -q --no-edit s; echo z>z; c after; o=$(bash $F 2>&1); ok "a post that came by a merge" 'grep -q "newest post: docs/devblog/p.md" <<<"$o"'
for i in $(seq 40); do echo "$i">"n$i"; c "n$i"; done; o=$(bash $F 2>&1); ok "many commits: the end of the list is there" 'grep -q "Earlier posts" <<<"$o"'
new long; echo a>a; c a; git tag v1; for i in $(seq 40); do echo $i>"note$i.md"; echo $i>"p$i.png"; done; c "many notes"; o=$(bash $F 2>&1); ok "a list that is cut says so" 'grep -q "of 40 are shown" <<<"$o"'
new index; mkdir -p docs/devblog; echo p>docs/devblog/2026-01-01-p.md; c "the post"; echo b>b; c "real work"; echo i>docs/devblog/README.md; echo t>docs/devblog/_template.md; echo n>docs/devblog/index.md; c "an index"; o=$(bash $F 2>&1); ok "the index of the posts is no post" 'grep -q "newest post: docs/devblog/2026-01-01-p.md" <<<"$o" && grep -q "| real work" <<<"$o"'
new withdrawn; mkdir -p docs/devblog; echo p>docs/devblog/one.md; c "first post"; echo b>b; c "real work"; echo q>docs/devblog/two.md; c "second post"; git rm -q docs/devblog/two.md; git commit -qm "withdrawn"; o=$(bash $F 2>&1); ok "a post that was withdrawn does not count" 'grep -q "newest post: docs/devblog/one.md" <<<"$o" && grep -q "| real work" <<<"$o"'
new dirty; echo a>a; c a; git tag v1; echo b>b; c b; echo new>new.txt; echo more>>a; o=$(bash $F 2>&1); ok "work that is not committed is mentioned" 'grep -q "not committed: 2" <<<"$o"'
new apart; echo a>a; c base; git checkout -qb s; echo s>s; c "side work"; git checkout -q main; seq 50 >big; c "main work"; o=$(bash $F s main 2>&1); ok "FROM on another branch: counted from where they parted, and said" 'grep -q "not an ancestor" <<<"$o" && ! grep -q "deletion" <<<"$o" && grep -q "Commits: 1 " <<<"$o"'
o=$(bash $F main~1 nowhere 2>&1); e=$?; ok "a name that is not there" '[ $e = 1 ] && grep -q "no commit or tag nowhere" <<<"$o"'
exit $bad
