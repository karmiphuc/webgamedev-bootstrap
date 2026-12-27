# Show me the two I’ll mix up

*Karmi’s devblog, 27 December 2026*

Morning, friends. Some mango and a nice kopi with breakfast today. I’m relieved we finally have a human-looking checkpoint for the soldiers in Code-Sculpted Armies.

This one is for anyone using the starter kit. You can try it with a whole army. You can also try it with two little buttons.

## Short version

- When you ask for variety, ask to see the two closest results together.
- Take away the easiest clue. Keep the camera still.
- After the repair, check the whole group again. Somebody else is now first in the queue.

## I asked for twenty

I asked my agent to work on the faces of the troops. Then I asked for twenty random faces. They still looked too much alike to me.

There is a small problem with the way I asked. If you give me twenty pictures, I have to remember the face in picture three when I get to picture seventeen. Say the fellow in seventeen has a very nice hat. I can tell you quite a bit about the hat.

Now put him beside number three. Take the hat off.

This is the part I want to bring back to the starter kit. We already ask for pictures of a change. Which pictures do we ask for?

## Try it before reading on

Here are two soldiers from the same study, an iron monk and a samurai. Each had several possible faces. These are the second choices for their roles.

Cover the right half. Look at the two men on the left, first from the front and then in clay. Where would you point to tell them apart?

![Iron monk II and Samurai II at the first checkpoint on the left, then both men after revision on the right. Each pair appears from the front, in clay at a turn and in profile.](iron-monk-and-samurai.jpg)

*We kept the camera, pose and light the same for each row. Both men on the left came from the first checkpoint. Both on the right came from the next one.*

Now uncover the right half. Look at the iron monk’s ear in the middle row. Then follow the line down from the samurai’s cheek to his chin. Look at where his mouth sits in profile.

Both heads changed. The samurai still has his little knot of hair. That was never the difficult bit.

## How did those two get picked?

By then my agent had made four choices for each of twenty roles. That gives us eighty heads. Some came from individual studies. Others were made by combining parts of those studies. The same nose or jaw could turn up again quite easily.

There are 3,160 ways of putting two of those heads together. The computer can have that job. :)

My agent put a grid with a point every 2.5 mm in front of each bare head and measured how far the surface came forward at each point. It used only places where both heads had skin. Hair, ears, clothing and the little shiny eyes sat out this round.

One detail matters. Imagine that at three points the second face is 3 mm nearer, 3 mm nearer and 3 mm nearer. Perhaps somebody moved the whole head. We haven’t learnt much about the nose.

Take the average difference away from every point first. Now ask how big the differences are that remain. Here’s the little calculation, with made-up distances in millimetres so you can check it yourself.

```js
function shapeGap(mm) {
  const mean = mm.reduce((a, b) => a + b, 0) / mm.length
  return Math.sqrt(mm.reduce((sum, d) => sum + (d - mean) ** 2, 0) / mm.length)
}

console.log(shapeGap([3, 3, 3]), shapeGap([0, 3, 0]).toFixed(2))
// 0 1.41
```

Only the middle point moved in the second example. Now we have a reason to look there.

Here’s what the [full comparison of the heads](https://github.com/karmiphuc/code-sculpted-armies/blob/e09a01af73324b61b5e419e29a0808e1ede3c98d/studio/tests/faces.mjs#L76-L113) turned up. The distances below are in the model’s own scale. A smaller number means the two surfaces were closer by this particular test.

| Which two | First checkpoint | After the change |
| --- | ---: | ---: |
| Iron monk II and Samurai II | 1.774 mm | 7.657 mm |
| Closest pair in the whole group | Those same two | Villager II and Legionary I, 2.079 mm |

[The studio notes](https://github.com/karmiphuc/code-sculpted-armies/blob/e09a01af73324b61b5e419e29a0808e1ede3c98d/studio/README.md#reading-the-checkpoint) give the measurements and what went into them.

Here are the villager and the legionary. The [comparison script](https://github.com/karmiphuc/code-sculpted-armies/blob/e09a01af73324b61b5e419e29a0808e1ede3c98d/studio/review/nearest.mjs) takes the pair at the top of the list and draws them under the same light. The upper row is clay. The lower one uses the public build’s procedural skin.

![The new closest pair. The villager and the legionary look similar around the brow in clay. Hair, lips and the outline of the jaw help distinguish them.](nearest-after.jpg)

Would you mistake the villager for the legionary? You might find them very easy to tell apart. This test never saw the width of a smile in motion, a hairstyle or a uniform. It only picked two people to invite over for a second look.

That’s also why I wouldn’t set a rule that every new head must be so many millimetres away from all the others. Imagine the poor last man’s nose.

## Why this matters when we ask an agent for a batch

There’s a related question in [Borse and colleagues’ work on repeated faces](https://arxiv.org/abs/2510.01399) at CVPR 2026. They look at people repeating within one generated picture and across separate pictures. Those are two chances for the same face to come back. Their research concerns image generators. Our example is a set of 3D meshes. The question travels quite well.

For a game, I’d add one more question. Can you still tell which is which in the few seconds you have to play?

**Let the computer choose a difficult pair. Let somebody looking at the game decide whether the difference matters.**

## Steal this

1. Pick one decision. Say the player needs to choose between a healing flask and a fire flask.
2. Put the two icons side by side at their real size on the phone. Hide the names.
3. Take away the colour for a moment. Can you point to the one you’d drink? Write down what you used.
4. If the answer was a guess, try changing the neck, stopper or outline. Put the colour and names back. Check again in the inventory, with the other bottles around them.

The [visual review guide](../VISUAL_GUIDE.md#5-review-loop) has a short version you can keep beside the screenshots.

## Next time

Some of the kit still needs fitting around these heads. A different jaw can make a difference to where the chin strap sits. That’s a good reason to keep the uniform handy after spending all this time taking it off.

If you only have time to send a friend two pictures, send the two you’re worried they’ll mix up.

Take care,

Karmi
