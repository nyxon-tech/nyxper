# Every language

What Nyxper made of recordings from [FLEURS](https://huggingface.co/datasets/google/fleurs) (sentences read aloud), compared with what was read. WER is the share of words that are wrong, CER the share of letters. Measured on 1 January 2027 with the engine in this repository, a whole sentence at a time.

Read these numbers as a rough guide. There are only 6 or 12 recordings for a language, so one bad recording moves a row by several points, and people in a real meeting are harder to understand than people who read. Nothing is said about WER where words are not separated by spaces.

These were scored when Nyxper still followed one reading of a sentence at a time; it follows four now, which helped Persian a little and left English where it was.

| Language | Code | WER % | CER % | Recordings | Into English | From English | MB |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Afrikaans | `af` | 9.5 | 3.0 | 6 | yes | yes | 38 |
| Albanian | `sq` |  |  |  | yes | yes | 37 |
| Amharic | `am` | 16.1 | 4.6 | 6 |  |  | 37 |
| Arabic | `ar` | 7.6 | 2.6 | 12 | yes | yes | 31 |
| Armenian | `hy` | 8.8 | 2.1 | 6 |  |  | 37 |
| Assamese | `as` | 9.7 | 3.4 | 6 |  |  | 38 |
| Azerbaijani | `az` | 6.6 | 1.5 | 12 | yes | yes | 31 |
| Bashkir | `ba` |  |  |  |  |  | 38 |
| Belarusian | `be` | 10.8 | 1.6 | 6 | yes | yes | 37 |
| Bengali | `bn` | 11.0 | 2.0 | 6 | yes | yes | 36 |
| Bosnian | `bs` | 7.2 | 3.9 | 6 | yes | yes | 37 |
| Bulgarian | `bg` | 5.8 | 1.8 | 6 | yes | yes | 37 |
| Burmese | `my` |  | 9.4 | 6 |  |  | 36 |
| Cantonese | `yue` |  | 7.1 | 6 |  |  | 40 |
| Chinese | `zh` |  | 6.9 | 12 | yes | yes | 37 |
| Croatian | `hr` | 8.9 | 1.8 | 6 | yes | yes | 37 |
| Czech | `cs` | 8.9 | 3.6 | 12 | yes | yes | 32 |
| Danish | `da` | 13.4 | 5.6 | 6 | yes | yes | 38 |
| Dutch | `nl` | 15.0 | 4.8 | 12 | yes | yes | 38 |
| English | `en` | 6.4 | 3.6 | 12 | yes | yes | 32 |
| Estonian | `et` | 14.9 | 1.9 | 6 | yes | yes | 38 |
| Finnish | `fi` | 8.5 | 0.9 | 12 | yes | yes | 38 |
| French | `fr` | 10.4 | 3.8 | 12 | yes | yes | 32 |
| Georgian | `ka` | 12.0 | 3.8 | 6 |  |  | 37 |
| German | `de` | 6.5 | 3.2 | 12 | yes | yes | 32 |
| Greek | `el` | 9.6 | 2.7 | 12 | yes | yes | 36 |
| Gujarati | `gu` | 18.9 | 8.7 | 6 | yes | yes | 38 |
| Hebrew | `he` | 23.8 | 7.9 | 12 | yes | yes | 38 |
| Hindi | `hi` | 11.9 | 5.3 | 12 | yes | yes | 32 |
| Hungarian | `hu` | 17.2 | 4.3 | 12 | yes | yes | 38 |
| Icelandic | `is` | 9.6 | 2.0 | 6 | yes | yes | 38 |
| Indonesian | `id` | 6.3 | 1.8 | 12 | yes | yes | 31 |
| Italian | `it` | 6.3 | 2.0 | 12 | yes | yes | 32 |
| Japanese | `ja` |  | 8.6 | 12 | yes | yes | 39 |
| Kannada | `kn` | 11.9 | 3.2 | 6 | yes | yes | 39 |
| Kazakh | `kk` | 14.5 | 3.9 | 6 |  |  | 38 |
| Khmer | `km` |  | 4.4 | 6 |  |  | 30 |
| Korean | `ko` | 16.6 | 3.0 | 12 | yes | yes | 38 |
| Kurdish (Kurmanji) | `kmr` |  |  |  |  |  | 37 |
| Kurdish (Sorani) | `ckb` | 37.0 | 7.6 | 12 |  |  | 37 |
| Kyrgyz | `ky` | 12.1 | 3.1 | 6 |  |  | 38 |
| Lao | `lo` |  | 14.2 | 6 |  |  | 37 |
| Latvian | `lv` | 12.1 | 2.6 | 6 | yes | yes | 37 |
| Lithuanian | `lt` | 7.0 | 1.8 | 6 | yes | yes | 37 |
| Macedonian | `mk` | 0.0 | 0.0 | 6 |  |  | 37 |
| Malay | `ms` | 8.1 | 3.4 | 6 | yes | yes | 31 |
| Malayalam | `ml` | 14.6 | 1.1 | 6 | yes | yes | 39 |
| Marathi | `mr` | 16.0 | 5.4 | 6 | yes | yes | 32 |
| Mongolian | `mn` | 12.6 | 3.0 | 6 |  |  | 37 |
| Norwegian | `no` | 7.8 | 2.8 | 6 | yes | yes | 38 |
| Odia | `or` | 24.5 | 10.8 | 6 |  |  | 38 |
| Persian | `fa` | 4.7 | 1.4 | 12 | yes | yes | 36 |
| Polish | `pl` | 5.6 | 1.6 | 12 | yes | yes | 32 |
| Portuguese | `pt` | 8.0 | 3.6 | 12 | yes | yes | 32 |
| Punjabi | `pa` | 19.2 | 5.6 | 6 |  |  | 38 |
| Romanian | `ro` | 15.4 | 5.6 | 12 | yes | yes | 37 |
| Russian | `ru` | 4.5 | 1.5 | 12 | yes | yes | 33 |
| Serbian | `sr` | 9.5 | 4.6 | 6 | yes | yes | 37 |
| Sinhala | `si` |  |  |  |  |  | 38 |
| Slovak | `sk` | 5.8 | 1.2 | 6 | yes | yes | 32 |
| Slovenian | `sl` | 8.1 | 2.0 | 6 | yes | yes | 37 |
| Spanish | `es` | 3.4 | 1.6 | 12 | yes | yes | 32 |
| Swedish | `sv` | 26.3 | 9.4 | 12 | yes | yes | 38 |
| Tajik | `tg` | 6.2 | 1.8 | 6 |  |  | 37 |
| Tamil | `ta` | 32.9 | 6.9 | 5 | yes | yes | 39 |
| Tatar | `tt` |  |  |  |  |  | 38 |
| Telugu | `te` | 13.4 | 3.1 | 6 | yes | yes | 39 |
| Thai | `th` |  | 6.1 | 12 | yes | yes | 37 |
| Turkish | `tr` | 8.1 | 2.4 | 12 | yes | yes | 31 |
| Turkmen | `tk` |  |  |  |  |  | 37 |
| Ukrainian | `uk` | 6.6 | 3.6 | 12 | yes | yes | 33 |
| Urdu | `ur` | 16.1 | 5.9 | 12 | yes | yes | 32 |
| Uzbek | `uz` | 37.3 | 10.5 | 6 |  |  | 34 |
| Vietnamese | `vi` | 4.6 | 2.3 | 12 | yes | yes | 37 |

- **Uzbek** is written with the newer letters (ş, ö, ñ) and the reference is not, which counts as an error each time. **Sorani Kurdish** has a similar difference in where words are joined: compare its WER with its CER.
- **Tamil** has 5 recordings: in the sixth the reader says the sentence twice and the reference has it once.
- Where the three middle columns are empty there were no recordings in FLEURS. The language opens and writes its own script, and that is all that was checked.
- Two languages that are both translated into and from English are translated into each other through it.
- MB is the size of the speech model. Languages of one family share one.
