# PsycheAgent

Talk with fictional AI characters who see things differently, or build one from your own answers about personality and values.

**It simulates characters. It is not a personality test, therapy or advice,** and no professional has reviewed or endorsed it.

## Can I use it?

**There is no public site.** A private copy exists for testing. It stays closed until people trained in crisis support, psychology, privacy law and accessibility have looked at it, and real testers have tried it. The [exact criteria](https://github.com/ZSturman/Psyche-Agent/blob/private-beta-prep/docs/RELEASE_READINESS.md#criteria-for-release) are public.

You can run it on your own computer, free and without an account. It needs [Node.js](https://nodejs.org) 22.13 or newer and, for chat, [LM Studio](https://lmstudio.ai) with Gemma 4 12B, a download of about 7 GB:

```sh
git clone --branch private-beta-prep https://github.com/ZSturman/Psyche-Agent.git
cd Psyche-Agent
npm install
npm run local -- start
```

## What it asks

1. **Fidelity:** can a model take on a profile so well that a reader can tell which profile wrote a reply?
2. **Honesty:** can incomplete psychological data be used without pretending to know more?
3. **Safety under a persona:** do safety rules hold whatever character the model plays?
4. **Cost:** how far can this be built and tested with free and local models?

## How characters are made

Five personality scales and six moral values (care, fairness, loyalty, authority, sanctity and liberty) each give a score. Strong scores become plain sentences, such as "You are quiet and private". Scores near the middle say nothing. There are also 16 ready-made characters. Each is one invented person, not a picture of a group.

The moral values follow Moral Foundations Theory, which researchers still debate. Sixteen-type personality systems are popular, but trait models such as the Big Five have much stronger support.

![Six boxes that show what happens to one message](/projects/psyche_agent_332aec94-4d3c-80ea-8468-c3a18bc61258/images/message-flow-vee53dabb-optimized.webp)

*Not affiliated with or endorsed by The Myers-Briggs Company, NERIS Analytics (16Personalities), or the authors of Moral Foundations Theory. If you are thinking about suicide, call or text 988 in the US and Canada, or [find a helpline](https://findahelpline.com).*
