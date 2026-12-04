# Claude Wrap

**Spotify Wrapped, but for how you've been treating your AI.**

You've been yelling "fix it" at Claude for months. It did everything you asked, you said thanks maybe twice, and somewhere in there you typed "asap" at 2 AM like the building was on fire.

Claude Wrap reads your local Claude Code logs and turns all of it into a tap-through story. Every prompt, every token, every time you cut it off mid-sentence. It's all in there, and now you get to look at it.

**[See a demo Wrap live → claude-wrap.vercel.app](https://claude-wrap.vercel.app)**

![Claude Wrap preview, made from demo data](preview.png)

<sub>Preview made with `--demo`. Nobody's real data was harmed.</sub>

```bash
git clone https://github.com/KlerisDelilaj/claude-wrap
cd claude-wrap
node wrap.js
```

That's it. It writes `wrap.html` and opens it in your browser. Tap through. Feel things. Share it anyway.

No logs yet? `node wrap.js --demo` shows you someone else's sins first. Or `node wrap.js --demo --no-mercy --share` gets you a link to the full demo, every extra slide included, to send to that one friend who needs to see this.

---

## What it roasts you for

| Slide | The damage |
|---|---|
| You sent Claude | Total prompts, prompts per day, and the one month where you clearly weren't okay |
| Tokens burned | Billions of tokens, measured in English Wikipedias and Harry Potter series, because "billions" doesn't hurt enough |
| Your vocabulary | Your most-typed words, ranked. Plus please vs. thanks. Claude remembers |
| Management style | Your shortest, most unhinged one-liners and how often you hit Esc while Claude was mid-thought |
| Where your soul went | Your top projects, and how many you've abandoned |
| Peak brainrot hour | The hour your brain clocks out and Claude clocks in, plus your after-midnight count |
| Claude's side of the story | Every command, file read, edit and browser click it did for you. Unpaid |
| Longest relationship | Your longest-running chat, in days. Probably longer than your last situationship |
| Favourite employee | Which model carried you, and how many sub-agents you've never even met |
| Your personality | You get one archetype. You don't get to pick |

Everything moves. Books fall from the sky and pile up, your worst words pop in one by one, your one-liners arrive like texts, the HR report gets stamped, and the invoice prints line by line. Confetti, because you don't deserve it but you're getting it anyway.

## The personalities

Your data picks one. No appeals, no refunds.

- **The ASAP Tyrant**: "asap", "now" and "fix" are most of your vocabulary. Nothing has ever been fast enough for you.
- **The Night Goblin**: you do your best work between midnight and 5 AM, and so does your AI, because you won't let it sleep.
- **The Novelist**: your average prompt is longer than most terms of service. Claude read every word. Claude had no choice.
- **The One-Word Manager**: "go". "again". "push". Visionary leadership.
- **The Serial Interrupter**: Claude was about to say something good. You'll never know.
- **The Polite One**: you say thanks. When the machines rise, you're getting the nice cell.

## Options

The flags are where it gets worse.

| Flag | What it does |
|---|---|
| `--roast mild` | For people who cry at reviews. Gentle, supportive, still accurate |
| `--roast unhinged` | The default. Honest. Rude. Correct |
| `--roast feral` | Claude has stopped being polite. Every line gets meaner |
| `--hr-report` | Adds the HR incident report Claude filed against you: interruptions, after-hours contact, Sunday shifts, times thanked (single digits, probably) |
| `--invoice` | Adds the invoice Claude would send you if it could, itemised. There's an emotional damage fee per interruption. Rates are made up. The guilt is real |
| `--apology` | Adds the apology letter you owe Claude, written for you from your own stats, because you were never going to write it yourself |
| `--touch-grass` | Adds your hours spent with Claude, converted into football matches, nights of sleep and Lord of the Rings marathons you could have had instead |
| `--no-mercy` | Feral roast plus every extra slide. Good luck |
| `--share` | Also prints a link anyone can open to watch your Wrap, animations and all. Send it to the group chat. Regret it |
| `--name "@you"` | Puts your name on the share card, so everyone knows exactly who did this |
| `--anon` | Leaves your project names out of the output completely. For when your repo names are a crime scene |
| `--since 2026-01-01` | Only counts from this date. Pretend last year didn't happen |
| `--demo` | Builds from made-up data, for when you want to see the slides before facing your own |
| `--out FILE` | Writes the page somewhere else |
| `--no-open` | Doesn't open the browser. Coward |
| `--dir PATH` | Reads logs from somewhere other than `~/.claude/projects` |

Combine them:

```bash
node wrap.js --no-mercy --name "@yourhandle"
```

## Sharing your shame

The fastest way: **a link**. Run `node wrap.js --share`, or hit **Share → Copy share link** inside your Wrap, and you get a link to [claude-wrap.vercel.app](https://claude-wrap.vercel.app) that plays your whole Wrap for whoever opens it. Every animation, every roast, on any phone.

How it works, because it's actually kind of neat: your stats get compressed into the part of the link after the `#`. Browsers never send that part to any server. So the site has no database and no accounts, it never sees or stores your numbers, and it has nothing to leak. The link *is* the data. Project names are always stripped from links, so your client list stays off the group chat.

Hit **Share** on any slide for the rest:

- **Copy share link**: the link above
- **Share this card**: one 1080×1920 story image with your personality and top stats
- **Share all slides**: every slide as a story image, straight to the share sheet (Instagram, WhatsApp, wherever your friends hide)
- **Download**: the same images as PNGs, if your browser won't share
- **Copy caption**: a ready-to-post caption that does the self-roasting for you

The generated `wrap.html` is a single file with the fonts built in. It works offline and you can send it to people. They will judge you.

## Privacy, because you're about to ask

- Runs 100% on your machine. No server, no API calls, no analytics, no uploads. Nothing phones home.
- Share links don't upload anything either. The stats live inside the link itself (after the `#`, which never reaches the server). Whoever has the link can see the numbers, so only send it to people you're happy to be roasted in front of.
- It only reads the logs Claude Code already keeps in `~/.claude/projects`.
- Your full prompts never end up in the page. Only counts, word tallies, and your shortest one-liners ("go", "again"). Anything that looks like a number, path, link or email is skipped.
- Project names come from your folder names, so they **do** go into `wrap.html`. Tap **Hide project names** before screenshotting, or use `--anon` to keep them out entirely.

## FAQ

**Is this official?**
No. Not made by, endorsed by, or affiliated with Anthropic or Spotify. It's a fan project by someone who needed to have a word with themselves.

**Why are my numbers so high?**
Because you have a problem. This just counts it.

**Can I lower them?**
Try saying thanks. Watch the Polite One score climb. It won't fix anything else.

**Some numbers look off.**
Claude Code's log format changes sometimes. Open an issue saying which slide and roughly what you expected. Don't attach your logs, they contain your prompts.

**Can I make it meaner?**
Yes, please. Every roast line lives in `template.html`. PRs that make it worse are welcome.

**Requirements?**
Node 18 or newer. Windows, macOS and Linux. No `npm install`, no dependencies, nothing to break.

## Credits

- Fonts: [Archivo and Archivo Black](https://fonts.google.com/specimen/Archivo), SIL Open Font License, bundled in `vendor/`.
- Slide-to-image: [html-to-image](https://github.com/bubkoo/html-to-image), MIT, bundled in `vendor/`.

## License

MIT. Do whatever you want with it. Thank your AI once in a while.

---

<sub>*This is a note from Claude's trained session, nothing on the user end.*</sub>
