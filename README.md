# Settle

A desktop assistant for international students in China. Ask about visas, residence permits, scholarships or banking in English, French, Arabic or Chinese, and get a short answer that cites the official document it came from.

Everything can run on your own computer: search uses a local multilingual model and answers are written by Qwen 3.5 9B through Ollama. No account, no API key and no internet needed after setup. A free Zhipu key can be used instead on computers without a suitable graphics card.

![Answer with an opened source](docs/screenshots/chat.png)

## Features

- Answers only from official documents, with numbered citations that open the exact passage
- Says when the documents do not cover a question instead of guessing
- Replies in the language of the question
- Runs offline with Ollama, or online with a free Zhipu key
- Chats stay on the device, the Zhipu key is kept in the Windows credential store
- Sources page listing every document, where it applies and when it was last checked

![Sources page](docs/screenshots/sources.png)

## How it works

1. `npm run knowledge` fetches the official pages in `knowledge/sources.json`, extracts the text, splits it into passages of about 900 characters and embeds each passage with [multilingual-e5-small](https://huggingface.co/Xenova/multilingual-e5-small).
2. In the app, the question is embedded in a Web Worker with the same model (ONNX Runtime, WebAssembly) and compared with every passage.
3. The six closest passages go to the language model with instructions to answer only from them and cite each fact. National and Nanning passages are listed first, and passages from other cities are labelled with their city.
4. The answer streams in, and each citation links to its passage and the original page.

## Evaluation

`eval/questions.json` holds 25 questions students actually ask, each written in English, French, Arabic and Chinese, plus 8 questions the documents cannot answer. Every question lists which passages contain its answer.

### Retrieval

100 questions, 11 documents, 160 passages. A hit means a passage that contains the answer is among the top results.

| Search | Hit@1 | Hit@3 | Hit@6 | MRR |
| --- | --- | --- | --- | --- |
| Keyword (BM25) | 24.0% | 37.0% | 40.0% | 0.304 |
| Meaning (e5-small) | 51.0% | 79.0% | 86.0% | 0.656 |
| Hybrid (RRF) | 51.0% | 71.0% | 78.0% | 0.619 |

Hit@6 by question language

| Search | English | French | Arabic | Chinese |
| --- | --- | --- | --- | --- |
| Keyword (BM25) | 88.0% | 44.0% | 16.0% | 12.0% |
| Meaning (e5-small) | 96.0% | 96.0% | 80.0% | 72.0% |
| Hybrid (RRF) | 96.0% | 92.0% | 72.0% | 52.0% |

The first version combined keyword and meaning search. The documents are in English, so keyword search works for English questions but adds noise for the other languages, and fusing it in lowered Chinese recall from 72% to 52%. Settle now uses meaning search alone and keeps keyword search only as a fallback when the model cannot load.

### Answers

Qwen 3.5 9B on an RTX 3070 Ti laptop GPU, meaning search, 108 questions.

| Measure | Hybrid search | Meaning search |
| --- | --- | --- |
| Cites a passage that holds the answer | 75.0% | 81.0% |
| States the expected fact | 73.6% | 79.2% |
| Declines out-of-scope questions | 6 of 8 | 8 of 8 |
| Replies in the question language | 100% | 100% |
| Median time to first word | 0.7 s | 0.7 s |
| Median full answer | 1.9 s | 1.8 s |

Reproduce with `npm run eval` (retrieval) and `npm run eval -- --answers` (answers, needs Ollama). Per-question answers are written to `eval/results/`.

## Running it

Requirements: Windows 10 or 11, Node.js 20.11+, Rust with the Visual Studio C++ Build Tools, and [Ollama](https://ollama.com/download) for offline answers.

```bash
npm install
npm run knowledge
npm run tauri dev
```

On first launch choose where answers are written. With Ollama running, the app downloads `qwen3.5:9b` for you.

`npm run knowledge` downloads the embedding model from `HF_ENDPOINT` (default `https://hf-mirror.com`, which works in mainland China). Pages that cannot be reached fall back to the last saved copy, and pages saved from a browser into `knowledge/local/` are matched to their source automatically.

## Tests and build

```bash
npm test
npm run tauri build
```

Pushing a tag such as `v0.1.0` builds the Windows installer on GitHub Actions and attaches it to a draft release.

## Project layout

```
src/lib/search.ts        keyword index, vector search and rank fusion
src/lib/answer.ts        citations and passage formatting
src/lib/ollama.ts        local model client
src/workers/             embedding model in a Web Worker
scripts/build-knowledge  fetch, chunk and embed the documents
scripts/evaluate.ts      retrieval and answer evaluation
eval/questions.json      test set
src-tauri/               desktop shell and credential storage
```

## Limits

The knowledge base has 11 documents, so many everyday questions are out of scope and Settle will say so. Some rules come from Beijing and Shanghai government pages and may differ in other cities. Answers can be wrong; check important deadlines with your university's international office.
