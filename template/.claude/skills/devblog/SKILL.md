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
- **what broke,** and who noticed: a person, a test, a player? If the history does not say, neither does the post; ask Karmi in the message.
- **Karmi's own words** from messages, issues and briefs. One short real quote beats a paragraph about it.
- **three to five numbers** that carry the story, each with the place it comes from
- **a picture:** before and after is best. Open it and look at it before you use it. If there is none, a few lines of real output can do its job. Do not make a decorative one.

**Found a fault or a limit while checking?** Tell Karmi in the message first, with how to see it. The details stay out of the post until Karmi has decided: a public page is a bad place to learn about your own bug. But the post may not claim what the fault makes untrue. If "nobody can unlock it" has an exception that you know of, write what does hold ("editing the list no longer unlocks it"), and offer Karmi the line that names the exception. Limits that the project already admits in public belong in the post, next to the claim.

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

What goes in, about 800 to 1,200 words. These are ingredients, not headings. Merge, drop and reorder them so that the story decides:

1. **Title** that makes a friend curious: a small sentence, not a topic. "The check said clean", not "Improvements to scene validation".
2. **Hello.** A greeting, the breakfast, how things are. Two or three short paragraphs. If one real detail can carry the idea of the post, let it. If it does not fit by itself, let it be just breakfast.
3. **Short version.** Three or four bullets for people who leave now.
4. **The trouble,** told so that someone outside the project sees it. Explain every project word or drop it.
5. **What happened.** Two to four parts with headings that say something. Include what went wrong on our side.
6. **What it is an example of,** beyond this project. Tie it to something people talk about now, with a source. Then the lesson, in bold, said the way one would say it to a friend.
7. **What a reader can use tomorrow,** three to five things.
8. **What is still open,** honestly: the two or three limits that matter to a reader, in plain sentences. The rest goes into the message. Then sign off, without coming back to the comparison one last time.

**The trouble starts within the first 250 words.** What the project is fits in three sentences. History, features and promises come later, where the story needs them, or not at all.

**A reader of three posts must not see the mould.** Put the headings of the last posts beside yours: at most one may be the same, "Short version" included. If the repository has no posts yet, compare with `references/example.md`. If the last post ended with a list, end with something else. The turn of the story can also open it.

**One comparison for the whole post.** Pick the one that carries the idea and drop the others, however nice. An egg, a night guard and a soda bottle in one text cancel each other out.

**Few maxims.** A sentence that would look good on a mug ("green means I found nothing") is allowed once, as the lesson; the short version may say it in other words. Anywhere else, say what happened instead.

Passion comes from specifics, not from adjectives. "A hand that closed on the air beside a stretcher" does more than "I care deeply about quality".

### The topical part

Search for something recent and relevant. Prefer the original source, check whether there is a newer edition, and confirm a number in two places before using it. Quote it as worded ("completely agree that they always check" is not "check"). Say so when the source has something to sell. If you cannot open the page, leave the page out of the post, link and numbers alike: search excerpts and reprints of one press release are not a source. Say in the message what you would have used, so that Karmi can open it and decide. If nothing fits, leave the section to the lesson alone: a forced trend is worse than none.

## 5. Check it like a stranger

- Trace every number, quote and claim to its place. What cannot be traced goes out.
- Go through each "I" sentence: did Karmi say it, choose it or do it? Rewrite or cut the rest. What an agent did, found or decided is "my agent did", not "I did". Its reasons and opinions about the design are not Karmi's either: "we chose X because" needs Karmi's own words, or becomes "the agent went for X, and here is why".
- Go through each strong word: "never", "every", "nobody can", "proved". Does the evidence reach that far, and is an exception known? Say the smaller thing.
- Count the comparisons (one) and the maxims (one). Compare the headings with the last two posts.
- Could a friend who never saw the repository follow it?
- Nothing private: no names of other people, no employer, no secrets, no words from a private repository or message that Karmi has not agreed to share. When the post is public and the work is not, ask first.
- Open the picture once more, and follow every link.

## 6. Hand it over

Save it as `docs/devblog/YYYY-MM-DD-short-title.md` with today's date, unless the repository already keeps its posts somewhere or Karmi named a place. If the work is older, say in the text when it happened. Put pictures beside it and link the post from the README. Follow the repository's own rules for branches, checks and commits, and open a draft pull request. Without a remote, commit on a branch and say so. Merge only when Karmi says so.

In the message, give the link or the text, and then list:

- **the lines that speak for Karmi:** opinions, comparisons and the lesson, so that they can be changed
- anything you could not check, such as a page that would not open

## Making it a habit in a repository

When Karmi wants this at every major release, the repository's `AGENTS.md` or `CLAUDE.md` needs one line, so that every agent sees it at the right moment. Look first: games made from webgamedev-bootstrap already have it, and a second one there would clash with the next update of the kit. Elsewhere add:

> After a major release or a big merged pull request with a real lesson, offer a devblog post (skill: `devblog`).

It says "offer" on purpose. The personal part needs a person.
