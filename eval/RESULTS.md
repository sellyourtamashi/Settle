# Settle evaluation

11 documents, 160 passages, knowledge built 2026-12-20.

## Retrieval

100 questions in English, French, Arabic and Chinese. A hit means a passage that contains the answer is in the top results.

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
