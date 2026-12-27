---
name: devblog
description: Writes a personal devblog post in Karmi's voice about a release, a big pull request or a finished piece of work, in any repository, from its real history. Use it whenever Karmi asks for a devblog, a dev log, a release story, learning notes to publish, "share what we learned", or a post about a PR or version, even without the word devblog. Also use it to offer a post, in one line, right after a major version is released or a big pull request with a real lesson is merged. Not for changelogs, release notes, pull request texts, READMEs, a project's own working notes, API docs or commit messages.
---

# Devblog

A devblog post is one person telling friends what happened, what it felt like, and what they can take home. The changelog already says what changed. This says why anybody should care.

It is written for Karmi. If the repository belongs to somebody else, keep the method, leave `references/voice.md` aside, and ask for their name and how they like to sound.

Two things make or break it:

- **It is true.** It goes out under Karmi's name, so an invented breakfast or a rounded-up number is a lie told in someone else's voice.
- **It has one point.** A list of everything that happened is a changelog with feelings.

## 1. Is there a story?

A post is worth it when something was hard, surprising, wrong for a while, or changed how the work is done. A version bump, a dependency update or a row of small fixes is not.

This holds even when Karmi names the change. Then say in a line why it is no post, put a ready changelog entry in the message (without editing the file), and point to a better story nearby if the history has one. If Karmi still wants the post, write it, and keep it as short as the story: 200 words are fine.

When you offer a post unasked, offer once, in one sentence that names the story you would tell. Do not start writing.

## 2. Collect the facts

Run `bash <this skill>/scripts/facts.sh [FROM] [TO]` inside the repository. Without arguments it covers everything since the last post, or else since the last tag. For one commit use `<commit>^ <commit>`, for a merged pull request the commit before it and its merge. Then read what it points at: pull request descriptions and comments, the changelog, notes, test output, and this conversation if the work happened here.

Look for:

- **the turn:** what did we believe, and what turned out to be true?
- **what broke,** and who noticed: a person, a test, a player?
- **Karmi's own words** from messages, issues and briefs. One short real quote beats a paragraph about it.
- **three to five numbers** that carry the story, each with the place it comes from
- **a picture:** before and after is best. Open it and look at it before you use it. If there is none, a few lines of real output can do its job. Do not make a decorative one.

**Found a fault while checking?** Tell Karmi in the message first, with how to see it. It stays out of the post until Karmi has decided: a public page is a bad place to learn about your own bug.

Read the last two or three posts too. The format should feel familiar. The jokes, the opening image and the lesson should not come back.

## 3. Ask for the personal part

Only Karmi knows it. Ask once the post is wanted, before writing, in one go, with choices to pick from where the tool allows it:

1. How are you, and how do you feel about this one? (proud, tired but happy, frustrated, relieved, excited...)
2. What did you have for breakfast? Or any small real thing from today.
3. Anything you want in, or want kept out?

Use only what comes back, and only for this post: an older breakfast or mood belongs to its own day. "Proud" allows "I'm proud of this one". It does not allow "my favourite part" or "I couldn't sleep".

**No answer possible** (a scheduled run, nobody there)? Write everything else and leave the opening as a visible gap: `> **Karmi, your two lines here:** how are you, and what was for breakfast?` Keep the pull request a draft and say what is missing. Do not fill it with something likely.

## 4. Write

Read `references/voice.md` for how Karmi sounds, and `references/example.md` for a finished post that Karmi approved. Match their level, not their sentences.

The shape, about 800 to 1,200 words. Merge or drop parts rather than squeeze all eight in:

1. **Title** that makes a friend curious: a small sentence, not a topic. "The check said clean", not "Improvements to scene validation".
2. **Hello.** A greeting, the breakfast, how things are. Two or three short paragraphs. If one real detail can carry the idea of the post, let it. If it does not fit by itself, let it be just breakfast.
3. **Short version.** Three or four bullets for people who leave now.
4. **Where it started.** The trouble, told so that someone outside the project sees it. Explain every project word or drop it.
5. **What happened.** Two to four parts with headings that say something. Include what went wrong on our side.
6. **The part that is bigger than this project.** What is this an example of? Tie it to something people talk about now, with a source. Then the lesson, in one bold sentence.
7. **Steal this.** Three to five things a reader can use tomorrow in their own work.
8. **What's next.** Honest about what is still open. Then sign off.

Passion comes from specifics, not from adjectives. "A hand that closed on the air beside a stretcher" does more than "I care deeply about quality".

### The topical part

Search for something recent and relevant. Prefer the original source, check whether there is a newer edition, and confirm a number in two places before using it. Quote it as worded ("completely agree that they always check" is not "check"). Say so when the source has something to sell. If you cannot open the page, leave its numbers out: search excerpts and reprints of one press release are not a second source. Say in the message what you would have used, so that Karmi can open it and decide. If nothing fits, leave the section to the lesson alone: a forced trend is worse than none.

## 5. Check it like a stranger

- Trace every number, quote and claim to its place. What cannot be traced goes out.
- Go through each "I" sentence: did Karmi say it, choose it or do it? Rewrite or cut the rest. What an agent did is "my agent did", not "I did".
- Could a friend who never saw the repository follow it?
- Nothing private: no names of other people, no employer, no secrets, no words from a private repository or message that Karmi has not agreed to share. When the post is public and the work is not, ask first.
- Open the picture once more, and follow every link.

## 6. Hand it over

Save it as `docs/devblog/YYYY-MM-DD-short-title.md` with today's date, unless the repository already keeps its posts somewhere. If the work is older, say in the text when it happened. Put pictures beside it and link the post from the README. Follow the repository's own rules for branches, checks and commits, and open a draft pull request. Without a remote, commit on a branch and say so. Merge only when Karmi says so.

In the message, give the link or the text, and then list:

- **the lines that speak for Karmi:** opinions, comparisons and the lesson, so that they can be changed
- anything you could not check, such as a page that would not open

## Making it a habit in a repository

When Karmi wants this at every major release, the repository's `AGENTS.md` or `CLAUDE.md` needs one line, so that every agent sees it at the right moment. Look first: games made from webgamedev-bootstrap already have it, and a second one there would clash with the next update of the kit. Elsewhere add:

> After a major release or a big merged pull request with a real lesson, offer a devblog post (skill: `devblog`).

It says "offer" on purpose. The personal part needs a person.
