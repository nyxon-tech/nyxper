<p align="center">
  <img src="./docs/hero.webp" width="100%" alt="Nyxper: say it in your language, they read it in theirs. A cloth of silk in orange, red and blue that a voice has moved.">
</p>

<p align="center"><b>English</b> · <a href="./README.fa.md">فارسی</a> · <a href="https://nyxper.nyxon.tech"><b>Try it in your browser</b></a></p>

# Nyxper

**Live captions and translation for online meetings, in 74 languages, inside a browser tab.** You talk; the words appear while you are still talking, in your language and in the reader's. Nyxper works out by itself which language it is. There is no server, no account and no key, and no sound leaves the device.

The engine is written from scratch in [Blood](https://github.com/anomalyco/blood). It comes to 618 KB of WebAssembly (233 KB gzipped) with no other library in it, and it runs the speech models of Telegram's [TinyASR](https://github.com/dkaraush/tinyasr) and the translation models of Firefox.

<p align="center">
  <img src="./docs/live.webp" width="100%" alt="A recording of the page: somebody speaks Persian and then German; the words come up as they are said and the English translation follows under them.">
</p>

## What it does

- **Writes while you talk.** Six updates a second. One takes about 40 ms of work in Chrome on a laptop and 9 ms outside it, on one core.
- **Knows the language.** Say which one you speak, or let it detect it; then changing it in the middle of a meeting is fine too.
- **Translates.** 51 languages into English and out of it, and from one to another through English.
- **Goes back and corrects itself.** A word that was hard to hear is often said again. When it is heard well the second time, Nyxper listens to the earlier sentence once more at that one place and corrects it, but only when the sound agrees.
- **Listens for your names.** Give it the names and terms of the meeting or the course, and it writes them as you did.
- **Keeps quiet when nobody speaks.** Coughs, hums and mouth noises are not turned into words.
- **Takes out slips**, in English and Persian. "On Tuesday, no sorry, on Wednesday" becomes "on Wednesday". "I I I think" becomes "I think". What was taken back can still be shown.
- **Works offline**, page and all, for the languages you have used. A language is 30 to 40 MB, fetched once. A line that breaks goes on where it stopped.

## Put it in your own meeting

Every participant's browser listens to its own microphone. So the cost does not grow with the meeting, there is no doubt who spoke, and what travels between people is a line of text over whatever already connects them.

```js
import { captions } from "./captions.js";

const mine = captions({
  read: "en",                                               // what the readers understand
  names: ["Nyxon", "Fourier"],                              // what will be said, as it should be written
  onwords: ({ words }) => show(words),                      // may still change
  online: ({ id, clean, other }) => send(id, clean, other), // settled, with its translation
});

await mine.listen(await navigator.mediaDevices.getUserMedia({ audio: true }));
```

Copy `captions.js`, `worker.js`, `nyxper.js`, `shelf.js` and `nyxper.wasm` from [`web/`](./web). The options are described at the top of [`captions.js`](./web/captions.js). The same `id` comes again when its translation is ready, or when a later sentence made an earlier one clearer, so keep the last one.

The engine is also a C library and a command line; see [Build](#build).

## How good is it

Everything here was measured with this code on one laptop (Intel i5-12450H, one core) on 1 January 2027. WER is the share of words that are wrong, CER the share of letters.

| Test | WER | CER |
| --- | --- | --- |
| Persian, read aloud (FLEURS, 157 recordings) | 6.6 % | 2.3 % |
| Persian, spontaneous, over the phone (40 recordings, 46 minutes) | 14.8 % | 6.0 % |
| Persian, read aloud, with noise nearly as loud as the voice (100 recordings, 0 to 6 dB) | 11.4 % | 4.6 % |
| English, read aloud (FLEURS, 80 recordings) | 9.5 % | 4.7 % |

The makers of the [phone recordings](https://huggingface.co/datasets/shenasa/persian-colloquial-spontaneous-test) publish 34 to 40 % WER for whisper-large-v3-turbo on them. Their scoring is not identical to ours, so take it as a direction and not as a ranking.

**[Every language, one by one](./docs/languages.md).** 68 of the 74 were scored against recordings, 6 or 12 for each (5 for Tamil). In the middle of the list one word in ten is wrong; Spanish, Russian, Vietnamese, Persian and Polish are near one in twenty, and Swedish, Odia, Hebrew and Tamil are clearly weaker.

### Cost

| | |
| --- | --- |
| One update of the live words, median and 95th percentile | 9 and 18 ms |
| The same in Chrome, while it also translates | 29 to 48, and 53 to 81 ms |
| Hearing a finished sentence once more, for each second of it | 80 ms |
| Telling the language, from 4 seconds of speech | 77 ms |
| Memory: one speaker, outside a browser | about 110 MB |
| Memory: the page, with one language and its translation | about 300 MB |

These numbers are work, not delay. A word also has to be heard before it can be written, and a sentence is settled half a second after its speaker stops, or 1.3 seconds when it sounds unfinished.

### Telling the language

360 recordings in 30 languages, choosing among everything it knows: right in 46 % after one second, 69 % after two and 89 % after four. So Nyxper does not ask all the time. It stays with the language it is hearing, and only when the speech model itself doubts what it writes does it ask which language this is. That doubt is a good sign: with two recordings in each of 68 languages played to the Persian model, it was sure of Persian, of Tajik, which is close to it, and of English, which it also learnt, and unsure of every other. A finished sentence changes the language only when the other model believes it more.

It also starts from what is likely: the languages your browser is set to, and the one you spoke last time. When yours is one of them, it is sure within two seconds in 64 % of the recordings instead of 45 %, with no more of them wrong; any other language is still found. English said to the Persian model comes out in English letters, and that counts as a doubt too. If a meeting only has two languages, say so (`hear: ["fa", "en"]`) and it has less to be wrong about.

### Noise

470 recordings of people imitating sounds with their mouths, from [Fine-grained Vocal Imitation Set](https://zenodo.org/records/3538534), which hold no words: 45 became a line of text before there was a rule for it, and 11 do now, most of them syllables like "baba". None of the 157 read sentences is lost to the rule.

### Names

26 of the Persian recordings hold 29 rare names and terms. Without help 9 of them were written right; with a list of 101 words, 77 of which nobody said, 21 were. None of the 77 was written where it was not said, in these recordings or in 85 others.

### Going back

60 sentences in 12 languages were played with loud noise over them and then without it. 30 of the 120 lines changed: 26 got better, 3 had as many mistakes as before, 1 got worse. In 100 Persian sentences that have nothing to do with each other 1 line changed, with as many mistakes as before.

### Slips

100 sentences for each language, written by someone who had not seen the rules, most of them hard on purpose: 82 come out right in Persian and 82 in English. Repeated and broken-off words are nearly always caught. Something said and then taken back is understood a little more than half the time, and a correction that nothing announces ("on Monday Tuesday") is left as it is. Of 62,000 ordinary sentences 81 were changed.

### Next to the original

The recognition models are TinyASR's own and unchanged. Following one reading at a time, Nyxper wrote the same text as the original engine in 76 of 80 recordings, so its words are as good as TinyASR's and no better. One thing is set right in Persian afterwards, in `nyxper.js`: the half-space of a plural (شرکتهای becomes شرکت‌های), which the model writes now one way and now the other. What is new is around them: finding the language, translating, going back, taking out slips, telling noise from speech and cutting speech into sentences, all in 618 KB.

## What is in Blood

All of the engine: about 4,400 lines in [`src/`](./src), and no dependency.

| File | What it is |
| --- | --- |
| `kern`, `math` | matrix products over 4-bit and 8-bit weights, with SIMD |
| `fbank`, `front`, `enc`, `zip`, `dec` | sound to words: features, front end, both kinds of encoder that TinyASR has, transducer |
| `lid` | which language |
| `ears`, `vad`, `turn` | one speaker live: chunks, voice detection, where a sentence ends |
| `beam` | several readings of a finished sentence side by side, and the names to listen for |
| `past` | going back to what was misheard |
| `mend`, `known` | slips |
| `mt` | Marian translation models as Firefox has them |
| `web`, `main` | the library and the command line |

The page around it is plain JavaScript with no framework, no library and no build step; the cloth and the plates on it are drawn with the browser's own WebGL ([`scene.js`](./web/scene.js)).

## What it does not do

- It does not tell people apart who share one microphone.
- Names and rare terms are its commonest mistakes unless you give them to it, and the list counts when a sentence is settled, not in the live words.
- A sound that is nearly a syllable can still become a word.
- The translation models are small and take words literally at times. The translation of half a sentence is a guess until the sentence is over.
- Slips are taken out in English and Persian only.
- Going back needs words with spaces between them, so it does nothing in Chinese, Japanese or Thai.
- Bashkir, Kurmanji, Sinhala, Albanian, Turkmen and Tatar open and write, but there were no recordings to score them with.
- It has been run in Chrome and on Linux x86-64. Safari, Firefox, phones and watches have not been tried.

## Build

[Blood](https://github.com/anomalyco/blood) 0.0.28:

```bash
blood check && blood test
blood build --release --opt 3 -o nyxper
blood build nyxper --release --opt 3 --target wasm32-unknown-unknown --emit cdylib -o web/nyxper.wasm
```

```bash
node tools/models.mjs fa fa-en                                  # models into models/, hashes checked

./nyxper --live models/fa.tzf models/silero_vad.onnx talk.wav   # as it is spoken; 16 kHz mono WAV
./nyxper --lines models/fa.tzf one.wav two.wav three.wav        # one person, sentence by sentence, going back
./nyxper --which models/tinylid.bin talk.wav                    # which language
./nyxper --say models/fa-en.bin models/fa-en.spm lines.txt      # translate
./nyxper --mend lines.txt                                       # take the slips out
```

The page needs nothing but a static server: `python3 -m http.server -d web`. The speech models come from our copy of Telegram's, or from its repository on Hugging Face when ours does not answer, and the translation models from our copy of Mozilla's; the browser keeps both. To serve all of it yourself, as nyxper.nyxon.tech does, run `sh tools/site.sh` (4 GB of models), put your address into `near` and `words` in [`web/shelf.js`](./web/shelf.js), and start from [`tools/nginx.conf`](./tools/nginx.conf).

For C, Swift, Kotlin or anything else that can call a C library, build with `--emit cdylib` and no `--target`. The functions are in [`src/web.blood`](./src/web.blood), with what they take and return.

## Licence and thanks

The code is under the [Apache License 2.0](./LICENSE). The models keep their own licences and are not in this repository; [NOTICE](./NOTICE) lists everything it stands on. Most of all: [TinyASR](https://github.com/dkaraush/tinyasr) by Telegram, the [translation models](https://github.com/mozilla/translations) of Mozilla and the Bergamot project, and [Silero VAD](https://github.com/snakers4/silero-vad).

Made by [NYXON](https://nyxon.tech).
