<!-- An approved, published post (karmiphuc/code-sculpted-armies, docs/devblog), kept as an example of level and shape. Do not reuse its images, jokes, title pattern or sentences. Its parts and headings are one way to do it, not a form to fill in: do not take over the headings. It also stacks comparisons (egg, raisins, soda, a sleeping guard); a better post would have kept one. The picture and two links are left out here. -->

# The check said clean

*Karmi's devblog, 27 December 2026*

Morning cả nhà. (That's "morning, everyone" where I come from.)

Breakfast today was a sous vide egg, made in a rice cooker. How am I doing? Tired but happy. The commit log says I merged one big piece at 23:47 and the next one at 07:44, so the tired part has evidence. The happy part is what this post is about.

First, the egg. From the outside, every egg looks done. The shell will not tell you anything. You can trust the timer and you can trust the rice cooker, but sooner or later you have to crack it open and look.

I just spent a whole project learning that again, with soldiers.

## Short version

- I sculpt little soldiers in plain JavaScript, together with AI agents. My eyes kept finding men stuck inside things. The checks kept quiet.
- One check that said "clean" had looked at 14 scenes. We have 53.
- **Green means "I found nothing". It does not mean "I looked".**
- So ask what was not looked at, break things on purpose, and then open the picture yourself.

## Where it started

A soldier loading a howitzer was standing *inside* its steel leg. Two men carried a stretcher with their hands closed on the air next to the poles. A tank crew was stuck in the roof of their own tank, like raisins in a cake.

I would point at one, it got fixed, and then I found the next. Always the same kind of fault, and always found by me.

Years ago I wrote a [note about stress](https://github.com/karmiphuc/learning-journey/blob/master/daily-archive/2017/2017-07-06-chuyen-stress.md) that says some people are mineral water and some are soda. Shake the first and nothing happens. Shake the second and, well. On this one I was soda.

So I stopped asking for fixes and wrote down what I really wanted:

> Clipping and missed grips should be prevented when an object is created, not found later by me.

And one rule to go with it:

> Passing numbers are not proof.

## Four ways a check can say "clean" and be wrong

### 1. It never looked

The check skipped every scene without an object in it. Sounds fair: no object, nothing to bump into. But men can bump into each other. In one of the skipped scenes, two pairs of soldiers were running along inside one another.

*(Picture: Left: one pair put back in its old places, two men in one body. Right: the same moment after the repair.)*

The check never lied. It just never said "by the way, I skipped 39 scenes".

### 2. It looked at somebody else

The film and the check each worked out on their own where everybody stands. Two copies of the same truth, and they had drifted apart. One medic was measured 116 cm away from the place where he knelt in the film. The check was happy with a man nobody would ever see.

Now there is one piece of code for both. Before the film draws anything, it has to prove that its men are the men who were checked.

### 3. It was broken, and it broke quietly

This one turned up after we were done.

The film tool could finally refuse a bad scene. I was proud of that, and I still am. Everything was green, ready to merge. I typed six words: "Dblcheck and wrap up this one".

Back came two holes, in the refusal itself. If a check crashed without a word, that counted as a pass. And a broken number simply got lost on the way, because the next good number took its place. The guard at the door was asleep, and we had written "nobody suspicious came by" in the logbook.

### 4. It was right, and the picture was still wrong

One repair moved seven men apart so that nobody stood in anybody. Perfect numbers. Then the picture: two heads cut off at the top edge, in the one scene that exists to show *faces*. The second try had all the faces, behind a tree. The third was good.

None of our numbers told us. Somebody had to open the picture.

## The part I keep thinking about

It is not only my soldiers. In [Sonar's newest survey](https://www.sonarsource.com/company/press-releases/sonar-releases-2027-developer-survey-report/) of 1,026 developers and engineering managers, 94% do not fully trust that AI-written code is correct. And only 39% completely agree that they always check it before committing, down from 48% [a year earlier](https://www.theregister.com/2026/01/09/devs_ai_code/). (Sonar sells code checking, so take it with a pinch of salt.)

Maybe that is not laziness. Maybe we are just tired. A green line at the end of a long day is a very kind thing to see, and you want to believe it.

But when an agent writes the code *and* the check, both can have the same blind spot, and the green line only tells you that they agree with each other.

A check cares about exactly what somebody told it to care about, and nothing more. No test failed over a hand that closed on the air beside a stretcher. I was the only alarm we had, and what that alarm sounded like was me being frustrated.

So here is the lesson I am keeping: **that "no, this is not right yet" is not in the way of the work. It is the work.** Listen to it, and then teach it to the machine, one check at a time, so that you do not have to feel it twice for the same fault.

## Steal this

Five questions for the next time something tells you it is clean:

1. **What did you not look at?** Make it print the number it skipped.
2. **Did you look at the real thing, or at your own copy of it?**
3. **What do you say when you crash?** Silence is not a pass.
4. **Have I ever seen you fail?** Plant a fault and watch it turn red. Of our first 25 planted faults, five slipped through. Today there are 38 on the list and all of them get caught. The idea is not new: it is called mutation testing, and an early paper on it is from [1978](https://doi.org/10.1109/C-M.1978.218136).
5. **Has a human opened the picture?**

If you only take one, take number four. You get to break things and call it work :)

## What's next

There are still 24 smaller objects without a contract that says who holds them and where, so the work is not over. But I'm excited for it. From now on, when something new is wrong in a way we have taught it, the film says "no" before my eyes have to.

Now go crack one open.

Karmi
