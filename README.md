# Readback

**An avatar signs your notice in ASL. IRIS 5 reads the signing back. If a time, number, day or "not" changed, Deaf readers never see that clip.**

Live, no login: https://readbackasl.fly.dev · Test results: https://readbackasl.fly.dev/results

![Two avatars sign "Tickets cost $12." One is read back as $22 and held. One is read back as $12 and confirmed.](docs/home.png)

## The problem
Organisations have started to post avatar signing. Many of the people who press "publish" cannot sign, so they cannot see a wrong price or a missing "not". The Deaf reader finds out by acting on it. In a survey of Deaf and hard-of-hearing people across continents, many raised [inaccurate translation](https://arxiv.org/html/2512.08839v1) as a concern about sign language technology.

Translators already have a habit for this: translate it back and compare. Readback does that for signing.

## What it does
1. `POST /sign/generations`: an avatar signs each sentence on its own, so one bad line never spoils the rest.
2. `POST /sign/translations` with `iris.5.glance`: IRIS 5 watches that clip. It gets the video only, never the English. No `hint` is sent.
3. Plain code ([`src/facts.js`](src/facts.js)) compares times, days, dates, prices, numbers, "not" and key words. No language model decides.
4. A line that fails is signed again, same words, by a different avatar. Three tries at most.
5. Still failing: the clip is **held**. Readers see the English line and a clear warning. The owner can record a person signing it, and IRIS 5 checks that recording the same way.
6. Every clip on a reader's page has a **"This signing is wrong"** button. One report takes the clip down and sends a `bad` rating to `POST /feedback`. Readers outrank the machine.

## Measured
40 everyday lines. Each was signed once as written and once with one planted mistake (80 clips), and every readback was compared with the true line.

| | |
|---|---|
| Planted mistakes stopped | **39 of 40** |
| True lines confirmed on the first try | 25 of 40 |
| True lines confirmed after up to 3 signers | 31 of 40 |

The checker was written before this run. A review afterwards found opposite meanings it could have let through ("broken" for "working", "before" for "after"), so it was made stricter, with [tests](test/facts.test.js). `node bench/rescore.js` scores the same stored readbacks with today's checker: the numbers did not change. Raw output: [`bench/raw-iris.5.glance.json`](bench/raw-iris.5.glance.json), [`bench/retry.json`](bench/retry.json). Run it again with `node --env-file=.env bench/run.js`.

"Noon" shows why this is needed: every try at "The tour begins at noon" was read back as a tree or a forest.

## What it does not prove
- "Facts confirmed" means the facts survived a round trip. It does not grade the ASL. Facial grammar is not checked.
- When a true line is held, we do not know whether the avatar or the reader was wrong. We hold it either way.
- AM and PM are often not read back. The line still passes if the hour matches, and the owner is told to check it. A swapped AM and PM is held.
- Two facts that swap places inside one line ("from 1 to 4", "from 4 to 1") can get through.
- Avatar and reader come from the same company, so they can share blind spots.
- Retrying gives a wrong clip more chances to pass, so tries stop at three. We tested that: every planted line was also signed by the other two avatars (120 planted clips in all). The same 39 of 40 were stopped by every signer. One line got through, with two of the three signers: a planted "Friday" read back as "Monday". Raw output: [`bench/planted-retry.json`](bench/planted-retry.json).
- **No Deaf signer has graded these clips yet.** That is the next test and it matters more than this one.
- Not for emergencies, medical or police information. The server refuses common words for those and says to bring in a qualified interpreter.

## Run it
```bash
echo 'SIGN_SPEAK_API_KEY=s8k_sk_...' > .env
node --env-file=.env src/server.js   # http://localhost:8080, Node 22, no dependencies
npm test
```

## Limits in code
8 sentences a notice, 140 letters a sentence, 60 lines an hour per address, and a hard stop on total tries (`MAX_TRIES_TOTAL`; one try is one signing and one reading). The API key stays on the server. The owner can delete a notice and its clips from our server at any time; what Sign-Speak keeps follows its own policy.

## What is new, and credits
Everything in this repository was written for the IRIS 5 Hackathon during the submission period, with AI coding help. Signing and reading: Sign-Speak API. Typeface: Overpass (SIL OFL). MIT licence.
