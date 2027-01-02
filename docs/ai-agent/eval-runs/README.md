# Eval run archive

Every run of `scripts/ai-eval/runEval.ts` made for the Avandar agent work,
copied from `.temp/ai-eval/runs/` by `scripts/ai-eval/archiveEvalRuns.ts`.
Each folder holds `summary.json` (the row below) and `results.jsonl`
(every answer: its SQL, a preview of the result, the questions asked, the
grader's verdict, tokens, cost, and time). How to read and reproduce them:
[eval.md](../eval.md).

Runs with fewer than 45 questions are screens, reruns of single questions,
or smoke checks; the label says which. Times are UTC. The PDF table
assistant's runs are in [pdf/](pdf/README.md).

| Run (UTC) | Label | Correct | Needless | Missed | Sharing prompts | Cost per question | Latency p50 / p90 | Misses |
|---|---|---|---|---|---|---|---|---|
| [2026-11-07T20-54-49](2026-11-07T20-54-49-baseline_anthropic_claude-sonnet-5/results.jsonl) | `baseline:anthropic/claude-sonnet-5` | 2/2 | 0 | 0 | 0 | $0.01880 | 7.1 s / 7.1 s | none |
| [2026-11-07T20-55-34](2026-11-07T20-55-34-baseline_openai_gpt-5.6-terra/results.jsonl) | `baseline:openai/gpt-5.6-terra` | 43/45 | 0 | 0 | 0 | $0.00530 | 3.7 s / 6.9 s | N02 N11 |
| [2026-11-07T20-57-02](2026-11-07T20-57-02-baseline_anthropic_claude-sonnet-5/results.jsonl) | `baseline:anthropic/claude-sonnet-5` | 44/45 | 0 | 0 | 0 | $0.02551 | 4.4 s / 13.0 s | N11 |
| [2026-11-07T21-00-51](2026-11-07T21-00-51-pi_anthropic_claude-sonnet-5_off/results.jsonl) | `pi:anthropic/claude-sonnet-5@off` | 4/5 | 0 | 0 | 0 | $0.01081 | 6.9 s / 8.1 s | H01 |
| [2026-11-07T21-01-34](2026-11-07T21-01-34-pi_openai_gpt-5.6-terra_off/results.jsonl) | `pi:openai/gpt-5.6-terra@off` | 45/45 | 1 | 1 | 0 | $0.00583 | 2.6 s / 3.8 s | none |
| [2026-11-07T21-01-46](2026-11-07T21-01-46-pi_anthropic_claude-sonnet-5_off/results.jsonl) | `pi:anthropic/claude-sonnet-5@off` | 44/45 | 0 | 0 | 0 | $0.00453 | 3.8 s / 5.7 s | H06 |
| [2026-11-07T21-02-30](2026-11-07T21-02-30-pi_inception_mercury-3_off/results.jsonl) | `pi:inception/mercury-3@off` | 36/45 | 2 | 0 | 0 | $0.00018 | 1.0 s / 2.2 s | H01 H02 H04 H05 H06 H09 I04 N05 N09 |
| [2026-11-07T21-02-45](2026-11-07T21-02-45-pi_openai_gpt-6-luna_off/results.jsonl) | `pi:openai/gpt-6-luna@off` | 42/45 | 2 | 0 | 0 | $0.00026 | 2.3 s / 4.4 s | H07 I04 I08 |
| [2026-11-07T21-02-46](2026-11-07T21-02-46-pi_anthropic_claude-haiku-5.5_off/results.jsonl) | `pi:anthropic/claude-haiku-5.5@off` | 45/45 | 0 | 1 | 0 | $0.00030 | 2.5 s / 3.5 s | none |
| [2026-11-07T21-02-47](2026-11-07T21-02-47-pi_deepseek_deepseek-v4-flash_off/results.jsonl) | `pi:deepseek/deepseek-v4-flash@off` | 28/45 | 3 | 0 | 0 | $0.00029 | 2.3 s / 4.5 s | B02 F01 F02 F03 H01 H03 H04 H05 H06 H09 I08 I09 N02 N04 N05 N08 N09 |
| [2026-11-07T21-02-52](2026-11-07T21-02-52-pi_qwen_qwen3.7-flash_off/results.jsonl) | `pi:qwen/qwen3.7-flash@off` | 36/45 | 1 | 1 | 0 | $0.00009 | 2.6 s / 4.7 s | B10 F02 F03 H01 H06 H09 I04 N05 N09 |
| [2026-11-07T21-03-01](2026-11-07T21-03-01-pi_xiaomi_mimo-v2.6-flash_off/results.jsonl) | `pi:xiaomi/mimo-v2.6-flash@off` | 38/45 | 1 | 1 | 0 | $0.00013 | 3.1 s / 8.6 s | H01 H09 H10 I03 N01 N04 N12 |
| [2026-11-07T21-03-16](2026-11-07T21-03-16-pi_minimax_minimax-m3.1-flash_off/results.jsonl) | `pi:minimax/minimax-m3.1-flash@off` | 27/45 | 1 | 0 | 0 | $0.00074 | 3.8 s / 9.0 s | B06 F02 F03 H03 H04 H05 H07 H09 H10 I02 I03 I05 I08 N02 N03 N04 N05 N11 |
| [2026-11-07T21-03-29](2026-11-07T21-03-29-pi_z-ai_glm-5.3-flash_off/results.jsonl) | `pi:z-ai/glm-5.3-flash@off` | 41/45 | 0 | 0 | 0 | $0.00046 | 4.6 s / 13.1 s | H06 I04 N03 N08 |
| [2026-11-07T21-04-37](2026-11-07T21-04-37-pi_haiku-sonnet_1/results.jsonl) | `pi:haiku-sonnet#1` | 44/45 | 0 | 1 | 0 | $0.00025 | 2.7 s / 3.8 s | N11 |
| [2026-11-07T21-04-38](2026-11-07T21-04-38-pi_haiku-sonnet_2/results.jsonl) | `pi:haiku-sonnet#2` | 44/45 | 0 | 1 | 0 | $0.00050 | 2.5 s / 3.7 s | H07 |
| [2026-11-07T21-04-38](2026-11-07T21-04-38-pi_haiku-sonnet_3/results.jsonl) | `pi:haiku-sonnet#3` | 45/45 | 0 | 1 | 0 | $0.00025 | 2.6 s / 4.3 s | none |
| [2026-11-07T21-04-59](2026-11-07T21-04-59-baseline_claude-haiku-5.5_1/results.jsonl) | `baseline:claude-haiku-5.5#1` | 45/45 | 0 | 0 | 0 | $0.00142 | 4.1 s / 6.6 s | none |
| [2026-11-07T21-05-37](2026-11-07T21-05-37-pi_luna-haiku_2/results.jsonl) | `pi:luna-haiku#2` | 42/45 | 1 | 0 | 0 | $0.00026 | 2.4 s / 4.6 s | H07 I04 I07 |
| [2026-11-07T21-05-55](2026-11-07T21-05-55-baseline_claude-haiku-5.5_3/results.jsonl) | `baseline:claude-haiku-5.5#3` | 44/45 | 0 | 0 | 0 | $0.00135 | 4.1 s / 6.4 s | N11 |
| [2026-11-07T21-05-58](2026-11-07T21-05-58-baseline_claude-haiku-5.5_2/results.jsonl) | `baseline:claude-haiku-5.5#2` | 44/45 | 0 | 0 | 0 | $0.00130 | 4.1 s / 6.2 s | H06 |
| [2026-11-07T21-19-57](2026-11-07T21-19-57-pi_luna-haiku_1/results.jsonl) | `pi:luna-haiku#1` | 42/45 | 0 | 0 | 0 | $0.00192 | 2.5 s / 3.9 s | I02 I04 N09 |
| [2026-11-07T21-20-29](2026-11-07T21-20-29-pi_gpt-5.6-terra_2/results.jsonl) | `pi:gpt-5.6-terra#2` | 45/45 | 1 | 0 | 0 | $0.00614 | 2.3 s / 3.2 s | none |
| [2026-11-07T21-20-45](2026-11-07T21-20-45-pi_claude-sonnet-5_2/results.jsonl) | `pi:claude-sonnet-5#2` | 45/45 | 2 | 0 | 0 | $0.00498 | 3.7 s / 5.9 s | none |
| [2026-11-07T21-20-54](2026-11-07T21-20-54-baseline_gpt-5.6-terra_2/results.jsonl) | `baseline:gpt-5.6-terra#2` | 44/45 | 0 | 0 | 0 | $0.00517 | 3.8 s / 7.5 s | H07 |
| [2026-11-07T21-21-16](2026-11-07T21-21-16-baseline_claude-sonnet-5_2/results.jsonl) | `baseline:claude-sonnet-5#2` | 44/45 | 0 | 0 | 0 | $0.02341 | 5.1 s / 9.8 s | N11 |
| [2026-11-07T21-22-00](2026-11-07T21-22-00-final_pi_haiku-sonnet_5/results.jsonl) | `final:pi:haiku-sonnet#5` | 44/45 | 0 | 0 | 0 | $0.00028 | 2.4 s / 3.6 s | N06 |
| [2026-11-07T21-22-01](2026-11-07T21-22-01-final_pi_haiku-sonnet_2/results.jsonl) | `final:pi:haiku-sonnet#2` | 45/45 | 0 | 0 | 0 | $0.00028 | 2.3 s / 3.8 s | none |
| [2026-11-07T21-22-01](2026-11-07T21-22-01-final_pi_haiku-sonnet_3/results.jsonl) | `final:pi:haiku-sonnet#3` | 45/45 | 0 | 0 | 0 | $0.00055 | 2.4 s / 3.7 s | none |
| [2026-11-07T21-22-01](2026-11-07T21-22-01-final_pi_haiku-sonnet_4/results.jsonl) | `final:pi:haiku-sonnet#4` | 45/45 | 0 | 0 | 0 | $0.00028 | 2.3 s / 3.7 s | none |
| [2026-11-07T21-22-02](2026-11-07T21-22-02-final_pi_haiku-sonnet_1/results.jsonl) | `final:pi:haiku-sonnet#1` | 45/45 | 0 | 0 | 0 | $0.00029 | 2.2 s / 3.2 s | none |
| [2026-11-07T21-22-38](2026-11-07T21-22-38-final_pi_openai_gpt-6-luna/results.jsonl) | `final:pi:openai/gpt-6-luna` | 44/45 | 1 | 0 | 0 | $0.00027 | 2.5 s / 4.1 s | I07 |
| [2026-11-07T21-22-41](2026-11-07T21-22-41-final_pi_z-ai_glm-5.3/results.jsonl) | `final:pi:z-ai/glm-5.3` | 44/45 | 0 | 0 | 0 | $0.00210 | 2.1 s / 7.4 s | H09 |
| [2026-11-07T21-22-54](2026-11-07T21-22-54-final_pi_moonshotai_kimi-k2.6/results.jsonl) | `final:pi:moonshotai/kimi-k2.6` | 38/45 | 3 | 1 | 0 | $0.00138 | 2.9 s / 7.0 s | B08 H06 H09 I04 N04 N06 N10 |
| [2026-11-07T21-23-15](2026-11-07T21-23-15-final_pi_z-ai_glm-5.3-flash/results.jsonl) | `final:pi:z-ai/glm-5.3-flash` | 42/45 | 0 | 0 | 0 | $0.00060 | 4.0 s / 13.9 s | H06 H09 N08 |
| [2026-11-07T21-23-44](2026-11-07T21-23-44-final_pi_google_gemini-3.5-flash-lite/results.jsonl) | `final:pi:google/gemini-3.5-flash-lite` | 32/45 | 0 | 0 | 0 | $0.00158 | 1.5 s / 4.0 s | B01 B04 B09 H01 H05 H08 I01 I04 I07 N02 N05 N09 N11 |
| [2026-11-07T21-24-05](2026-11-07T21-24-05-final_pi_deepseek_deepseek-v4-pro/results.jsonl) | `final:pi:deepseek/deepseek-v4-pro` | 41/45 | 1 | 0 | 0 | $0.00120 | 4.0 s / 6.6 s | B08 H01 H09 N05 |
| [2026-11-07T21-24-34](2026-11-07T21-24-34-final_pi_qwen_qwen3.7-plus/results.jsonl) | `final:pi:qwen/qwen3.7-plus` | 40/45 | 2 | 0 | 0 | $0.00071 | 5.6 s / 8.6 s | H01 H06 H09 I04 N11 |
| [2026-11-07T21-25-31](2026-11-07T21-25-31-final_pi_xiaomi_mimo-v2.6-pro/results.jsonl) | `final:pi:xiaomi/mimo-v2.6-pro` | 40/45 | 0 | 1 | 0 | $0.00035 | 4.2 s / 12.7 s | H01 H03 H07 I04 N04 |
| [2026-11-07T21-54-02](2026-11-07T21-54-02-final_pi_haiku-sonnet_post-format/results.jsonl) | `final:pi:haiku-sonnet#post-format` | 45/45 | 0 | 0 | 0 | $0.00027 | 2.4 s / 3.2 s | none |
| [2026-11-08T02-05-30](2026-11-08T02-05-30-d21_anthropic_claude-sonnet-5_1/results.jsonl) | `d21:anthropic/claude-sonnet-5#1` | 1/1 | 0 | 0 | 0 | $0.02227 | 6.5 s / 6.5 s | none |
| [2026-11-08T02-05-40](2026-11-08T02-05-40-d21_anthropic_claude-sonnet-5_2/results.jsonl) | `d21:anthropic/claude-sonnet-5#2` | 1/1 | 0 | 0 | 0 | $0.02639 | 9.5 s / 9.5 s | none |
| [2026-11-08T02-05-49](2026-11-08T02-05-49-d21_openai_gpt-5.6-terra_1/results.jsonl) | `d21:openai/gpt-5.6-terra#1` | 1/1 | 0 | 0 | 0 | $0.01835 | 7.7 s / 7.7 s | none |
| [2026-11-08T02-05-54](2026-11-08T02-05-54-d21_openai_gpt-5.6-terra_2/results.jsonl) | `d21:openai/gpt-5.6-terra#2` | 1/1 | 0 | 0 | 0 | $0.00636 | 4.3 s / 4.3 s | none |
| [2026-11-08T02-06-51](2026-11-08T02-06-51-d21_sonnet-5_full/results.jsonl) | `d21:sonnet-5:full` | 42/45 | 1 | 0 | 0 | $0.02375 | 4.7 s / 11.7 s | F01 F02 F03 |
| [2026-11-08T02-07-18](2026-11-08T02-07-18-d21_followups_1/results.jsonl) | `d21:followups#1` | 5/5 | 0 | 0 | 0 | $0.01902 | 3.5 s / 5.8 s | none |
| [2026-11-08T02-07-31](2026-11-08T02-07-31-d21_followups_2/results.jsonl) | `d21:followups#2` | 5/5 | 0 | 0 | 0 | $0.01909 | 3.0 s / 6.0 s | none |
| [2026-11-08T02-22-16](2026-11-08T02-22-16-local_qwen3-4b_cloud-prompt/results.jsonl) | `local:qwen3-4b:cloud-prompt` | 8/45 | 0 | 2 | 0 | $0.00000 | 16.2 s / 79.1 s | B01 B02 B04 B05 B06 B07 B08 B10 F01 F02 F03 H01 H02 H03 H05 H06 H07 H08 H09 H10 I01 I02 I03 I04 I05 I07 I09 I10 N01 N02 N03 N04 N05 N09 N10 N11 N12 |
| [2026-11-08T02-45-55](2026-11-08T02-45-55-local_qwen3-4b_v1/results.jsonl) | `local:qwen3-4b:v1` | 28/45 | 0 | 2 | 0 | $0.00000 | 46.0 s / 62.2 s | B08 B09 H01 H02 H05 H06 H09 H10 I04 I07 I09 N03 N04 N05 N07 N09 N11 |
| [2026-11-08T02-54-28](2026-11-08T02-54-28-smoke/results.jsonl) | `smoke` | 1/1 | 0 | 0 | 0 | $0.00000 | 101.4 s / 101.4 s | none |
| [2026-11-08T03-22-42](2026-11-08T03-22-42-local_qwen3-4b_plan-v2/results.jsonl) | `local:qwen3-4b:plan-v2` | 17/45 | 16 | 1 | 0 | $0.00000 | 20.5 s / 40.6 s | B03 B04 B07 B10 H01 H02 H03 H04 H05 H06 H07 H08 H09 H10 I01 I02 I03 I04 I07 I08 I09 I10 N02 N04 N08 N09 N10 N11 |
| [2026-11-08T03-42-35](2026-11-08T03-42-35-local_qwen3-4b_plan-v3/results.jsonl) | `local:qwen3-4b:plan-v3` | 20/45 | 0 | 1 | 0 | $0.00000 | 18.2 s / 32.3 s | B01 B07 B08 B09 H01 H02 H04 H05 H06 H08 H09 H10 I02 I03 I07 I08 I09 I10 N01 N02 N04 N05 N08 N11 N12 |
| [2026-11-08T04-11-58](2026-11-08T04-11-58-capcheck/results.jsonl) | `capcheck` | 4/5 | 0 | 0 | 0 | $0.00042 | 2.6 s / 4.7 s | F01 |
| [2026-11-08T04-19-15](2026-11-08T04-19-15-local_Qwen3-4B-q4f16_1-MLC_screen/results.jsonl) | `local:Qwen3-4B-q4f16_1-MLC:screen` | 12/20 | 0 | 1 | 0 | $0.00000 | 15.1 s / 26.4 s | B09 H01 H05 H09 I07 I09 N04 N10 |
| [2026-11-08T04-24-40](2026-11-08T04-24-40-local_qwen3-4b_sql-v3/results.jsonl) | `local:qwen3-4b:sql-v3` | 26/45 | 0 | 1 | 0 | $0.00000 | 15.1 s / 24.2 s | B08 H01 H02 H05 H06 H08 H09 H10 I04 I06 I07 I08 I09 N01 N03 N04 N10 N11 N12 |
| [2026-11-08T04-27-02](2026-11-08T04-27-02-local_Qwen3.5-4B-q4f16_1-MLC_screen/results.jsonl) | `local:Qwen3.5-4B-q4f16_1-MLC:screen` | 9/20 | 0 | 1 | 0 | $0.00000 | 15.5 s / 77.1 s | B01 B05 H01 H03 H09 I01 I03 I05 I07 I09 N04 |
| [2026-11-08T04-37-54](2026-11-08T04-37-54-local_gemma-4-E2B-it-q4f16_1-MLC_screen/results.jsonl) | `local:gemma-4-E2B-it-q4f16_1-MLC:screen` | 2/20 | 2 | 2 | 0 | $0.00000 | 26.4 s / 50.2 s | B01 B03 B05 B07 B09 H01 H03 H05 H07 H09 I01 I03 I07 I09 N02 N04 N06 N08 |
| [2026-11-08T04-45-45](2026-11-08T04-45-45-local_Phi-4-mini-instruct-q4f16_1-MLC_screen/results.jsonl) | `local:Phi-4-mini-instruct-q4f16_1-MLC:screen` | 2/20 | 1 | 1 | 0 | $0.00000 | 18.8 s / 33.7 s | B01 B03 B05 B09 H01 H03 H05 H07 H09 I01 I03 I05 I07 I09 N04 N06 N08 N10 |
| [2026-11-08T04-55-27](2026-11-08T04-55-27-local_Ministral-3-3B-Instruct-2512-BF16-q4f16_1-MLC_screen/results.jsonl) | `local:Ministral-3-3B-Instruct-2512-BF16-q4f16_1-MLC:screen` | 0/20 | 0 | 2 | 0 | $0.00000 | 28.7 s / 47.0 s | B01 B03 B05 B07 B09 H01 H03 H05 H07 H09 I01 I03 I05 I07 I09 N02 N04 N06 N08 N10 |
| [2026-11-08T05-05-29](2026-11-08T05-05-29-local_Qwen2.5-Coder-3B-Instruct-q4f16_1-MLC_screen/results.jsonl) | `local:Qwen2.5-Coder-3B-Instruct-q4f16_1-MLC:screen` | 9/20 | 0 | 2 | 0 | $0.00000 | 24.9 s / 64.4 s | B01 B09 H01 H03 H05 H07 H09 I03 I05 N04 N10 |
| [2026-11-08T05-12-00](2026-11-08T05-12-00-local_Qwen3.5-2B-q4f16_1-MLC_screen/results.jsonl) | `local:Qwen3.5-2B-q4f16_1-MLC:screen` | 0/20 | 5 | 0 | 0 | $0.00000 | 20.2 s / 28.8 s | B01 B03 B05 B07 B09 H01 H03 H05 H07 H09 I01 I03 I05 I07 I09 N02 N04 N06 N08 N10 |
| [2026-11-08T05-17-45](2026-11-08T05-17-45-local_Llama-3.2-3B-Instruct-q4f16_1-MLC_screen/results.jsonl) | `local:Llama-3.2-3B-Instruct-q4f16_1-MLC:screen` | 1/20 | 0 | 2 | 0 | $0.00000 | 13.6 s / 23.7 s | B01 B03 B05 B09 H01 H03 H05 H07 H09 I01 I03 I05 I07 I09 N02 N04 N06 N08 N10 |
| [2026-11-08T07-10-40](2026-11-08T07-10-40-local_Qwen3-4B-q4f16_1-MLC_screen2/results.jsonl) | `local:Qwen3-4B-q4f16_1-MLC:screen2` | 12/20 | 0 | 1 | 0 | $0.00000 | 15.4 s / 26.5 s | B09 H01 H05 H09 I07 I09 N04 N10 |
| [2026-11-08T07-17-27](2026-11-08T07-17-27-local_Qwen3.5-4B-q4f16_1-MLC_screen2/results.jsonl) | `local:Qwen3.5-4B-q4f16_1-MLC:screen2` | 10/20 | 0 | 1 | 0 | $0.00000 | 14.1 s / 53.1 s | B01 B05 H01 H03 H09 I01 I03 I05 I07 N04 |
| [2026-11-08T07-38-12](2026-11-08T07-38-12-local_gemma-4-E2B-it-q4f16_1-MLC_screen2/results.jsonl) | `local:gemma-4-E2B-it-q4f16_1-MLC:screen2` | 2/20 | 2 | 2 | 0 | $0.00000 | 26.0 s / 290.3 s | B01 B03 B05 B07 B09 H01 H03 H05 H07 H09 I01 I03 I07 I09 N02 N04 N06 N08 |
| [2026-11-08T07-51-22](2026-11-08T07-51-22-local_Qwen3.5-2B-q4f16_1-MLC_screen2/results.jsonl) | `local:Qwen3.5-2B-q4f16_1-MLC:screen2` | 0/20 | 5 | 0 | 0 | $0.00000 | 19.8 s / 109.5 s | B01 B03 B05 B07 B09 H01 H03 H05 H07 H09 I01 I03 I05 I07 I09 N02 N04 N06 N08 N10 |
| [2026-11-08T08-11-59](2026-11-08T08-11-59-local_Ministral-3-3B-Instruct-2512-BF16-q4f16_1-MLC_screen2/results.jsonl) | `local:Ministral-3-3B-Instruct-2512-BF16-q4f16_1-MLC:screen2` | 0/20 | 0 | 2 | 0 | $0.00000 | 34.9 s / 194.1 s | B01 B03 B05 B07 B09 H01 H03 H05 H07 H09 I01 I03 I05 I07 I09 N02 N04 N06 N08 N10 |
| [2026-11-08T08-21-38](2026-11-08T08-21-38-local_Qwen2.5-Coder-3B-Instruct-q4f16_1-MLC_screen2/results.jsonl) | `local:Qwen2.5-Coder-3B-Instruct-q4f16_1-MLC:screen2` | 8/20 | 0 | 2 | 0 | $0.00000 | 25.3 s / 65.3 s | B01 B09 H01 H03 H05 H07 H09 I03 I05 I09 N04 N10 |
| [2026-11-08T08-22-12](2026-11-08T08-22-12-online_haiku-sonnet_regression/results.jsonl) | `online:haiku-sonnet:regression` | 44/45 | 0 | 0 | 0 | $0.00058 | 2.4 s / 3.5 s | N05 |
| [2026-11-08T08-22-20](2026-11-08T08-22-20-n05_1/results.jsonl) | `n05#1` | 1/1 | 0 | 0 | 0 | $0.00020 | 2.5 s / 2.5 s | none |
| [2026-11-08T08-22-25](2026-11-08T08-22-25-n05_2/results.jsonl) | `n05#2` | 1/1 | 0 | 0 | 0 | $0.00032 | 3.5 s / 3.5 s | none |
| [2026-11-08T08-22-28](2026-11-08T08-22-28-n05_3/results.jsonl) | `n05#3` | 1/1 | 0 | 0 | 0 | $0.00022 | 2.5 s / 2.5 s | none |
| [2026-11-08T08-22-33](2026-11-08T08-22-33-n05_4/results.jsonl) | `n05#4` | 1/1 | 0 | 0 | 0 | $0.00029 | 3.1 s / 3.1 s | none |
| [2026-11-08T08-35-22](2026-11-08T08-35-22-local_qwen3-4b_final/results.jsonl) | `local:qwen3-4b:final` | 26/45 | 0 | 1 | 0 | $0.00000 | 15.1 s / 24.1 s | B08 B09 H01 H02 H05 H06 H09 H10 I04 I06 I07 I08 I09 N01 N03 N04 N10 N11 N12 |
| [2026-11-08T08-50-49](2026-11-08T08-50-49-local_qwen3-qwen35_final/results.jsonl) | `local:qwen3-qwen35:final` | 26/45 | 0 | 1 | 0 | $0.00000 | 15.4 s / 28.1 s | B08 B09 H01 H02 H05 H06 H09 H10 I04 I06 I07 I08 I09 N01 N03 N04 N10 N11 N12 |
| [2026-11-08T09-04-48](2026-11-08T09-04-48-local_qwen3-4b_final2/results.jsonl) | `local:qwen3-4b:final2` | 26/45 | 0 | 1 | 0 | $0.00000 | 15.1 s / 24.1 s | B08 B09 H01 H02 H05 H06 H09 H10 I04 I06 I07 I08 I09 N03 N04 N07 N10 N11 N12 |
| [2026-11-08T14-24-03](2026-11-08T14-24-03-d31_today-haiku-5.5_1/results.jsonl) | `d31:today-haiku-5.5#1` | 44/45 | 0 | 0 | 0 | $0.00131 | 4.1 s / 6.2 s | N04 |
| [2026-11-08T14-24-03](2026-11-08T14-24-03-d31_today-haiku-5.5_2/results.jsonl) | `d31:today-haiku-5.5#2` | 45/45 | 0 | 0 | 0 | $0.00145 | 4.1 s / 6.3 s | none |
| [2026-11-08T15-12-12](2026-11-08T15-12-12-d04_online-agent/results.jsonl) | `d04:online-agent` | 44/45 | 1 | 0 | 0 | $0.00031 | 2.4 s / 3.8 s | H06 |
| [2026-11-08T15-12-20](2026-11-08T15-12-20-d04_h06_1/results.jsonl) | `d04:h06#1` | 1/1 | 0 | 0 | 0 | $0.00036 | 3.4 s / 3.4 s | none |
| [2026-11-08T15-12-24](2026-11-08T15-12-24-d04_h06_2/results.jsonl) | `d04:h06#2` | 1/1 | 0 | 0 | 0 | $0.00036 | 3.2 s / 3.2 s | none |
| [2026-11-08T15-12-28](2026-11-08T15-12-28-d04_h06_3/results.jsonl) | `d04:h06#3` | 1/1 | 0 | 0 | 0 | $0.00033 | 3.0 s / 3.0 s | none |
| [2026-11-08T15-12-33](2026-11-08T15-12-33-d04_h06_4/results.jsonl) | `d04:h06#4` | 1/1 | 0 | 0 | 0 | $0.00033 | 2.9 s / 2.9 s | none |
| [2026-11-09T00-15-53](2026-11-09T00-15-53-phase-1a_agent-45/results.jsonl) | `phase-1a:agent-45` | 45/45 | 0 | 0 | 0 | $0.00030 | 2.7 s / 8.8 s | none |
| [2026-11-09T00-16-32](2026-11-09T00-16-32-phase-1a_agent-page/results.jsonl) | `phase-1a:agent-page` | 6/6 | 0 | 0 | 0 | $0.00021 | 5.5 s / 5.9 s | none |
| [2026-11-09T00-17-00](2026-11-09T00-17-00-phase-1a_agent-page_2/results.jsonl) | `phase-1a:agent-page #2` | 6/6 | 0 | 0 | 0 | $0.00019 | 5.4 s / 6.0 s | none |
| [2026-11-09T00-17-35](2026-11-09T00-17-35-phase-1a_agent-page_3/results.jsonl) | `phase-1a:agent-page #3` | 6/6 | 0 | 0 | 0 | $0.00019 | 7.9 s / 8.3 s | none |
| [2026-11-09T00-18-12](2026-11-09T00-18-12-phase-1a_today-page/results.jsonl) | `phase-1a:today-page` | 2/3 | 1 | 0 | 0 | $0.00190 | 6.3 s / 7.1 s | P01 |
| [2026-11-09T04-05-30](2026-11-09T04-05-30-phase-1a-redaction_agent-page/results.jsonl) | `phase-1a-redaction:agent-page` | 7/7 | 0 | 0 | 0 | $0.00036 | 2.2 s / 2.7 s | none |
| [2026-11-09T04-06-00](2026-11-09T04-06-00-phase-1a-redaction_agent-page/results.jsonl) | `phase-1a-redaction:agent-page` | 6/7 | 1 | 0 | 0 | $0.00021 | 1.8 s / 2.7 s | P07 |
| [2026-11-09T04-06-49](2026-11-09T04-06-49-phase-1a-redaction_agent-page/results.jsonl) | `phase-1a-redaction:agent-page` | 7/7 | 0 | 0 | 0 | $0.00031 | 1.8 s / 2.9 s | none |
| [2026-11-09T04-07-01](2026-11-09T04-07-01-phase-1a-redaction_p07-repeat/results.jsonl) | `phase-1a-redaction:p07-repeat` | 1/1 | 0 | 0 | 0 | $0.00019 | 2.0 s / 2.0 s | none |
| [2026-11-09T04-07-05](2026-11-09T04-07-05-phase-1a-redaction_p07-repeat/results.jsonl) | `phase-1a-redaction:p07-repeat` | 1/1 | 0 | 0 | 0 | $0.00019 | 2.0 s / 2.0 s | none |
| [2026-11-09T04-08-54](2026-11-09T04-08-54-phase-1a-redaction_agent-45/results.jsonl) | `phase-1a-redaction:agent-45` | 45/45 | 0 | 0 | 0 | $0.00026 | 2.1 s / 3.3 s | none |
| [2026-11-09T04-39-31](2026-11-09T04-39-31-phase-1a-redaction-review_agent-45/results.jsonl) | `phase-1a-redaction-review:agent-45` | 43/45 | 0 | 0 | 0 | $0.00030 | 2.4 s / 3.4 s | H06 N04 |
| [2026-11-09T04-39-38](2026-11-09T04-39-38-phase-1a-redaction-review_agent-page/results.jsonl) | `phase-1a-redaction-review:agent-page` | 7/7 | 0 | 0 | 0 | $0.00022 | 1.8 s / 2.6 s | none |
| [2026-11-09T04-39-55](2026-11-09T04-39-55-phase-1a-redaction-review_rerun/results.jsonl) | `phase-1a-redaction-review:rerun` | 2/2 | 0 | 0 | 0 | $0.00036 | 3.6 s / 3.6 s | none |
| [2026-11-09T04-40-01](2026-11-09T04-40-01-phase-1a-redaction-review_rerun/results.jsonl) | `phase-1a-redaction-review:rerun` | 1/2 | 0 | 0 | 0 | $0.00039 | 3.7 s / 3.7 s | H06 |
| [2026-11-09T04-40-06](2026-11-09T04-40-06-phase-1a-redaction-review_rerun/results.jsonl) | `phase-1a-redaction-review:rerun` | 2/2 | 0 | 0 | 0 | $0.00032 | 3.2 s / 3.2 s | none |
| [2026-11-09T04-58-02](2026-11-09T04-58-02-phase-1a-redaction-review2_agent-page/results.jsonl) | `phase-1a-redaction-review2:agent-page` | 6/7 | 0 | 1 | 0 | $0.00034 | 1.9 s / 2.1 s | P04 |
| [2026-11-09T04-58-42](2026-11-09T04-58-42-phase-1a-redaction-review2_agent-45/results.jsonl) | `phase-1a-redaction-review2:agent-45` | 43/45 | 0 | 0 | 0 | $0.00062 | 2.1 s / 3.3 s | N02 N04 |
| [2026-11-09T04-59-12](2026-11-09T04-59-12-phase-1a-redaction-review2_rerun/results.jsonl) | `phase-1a-redaction-review2:rerun` | 2/3 | 0 | 2 | 0 | $0.00018 | 2.1 s / 2.3 s | P04 |
| [2026-11-09T04-59-17](2026-11-09T04-59-17-phase-1a-redaction-review2_rerun/results.jsonl) | `phase-1a-redaction-review2:rerun` | 2/3 | 0 | 0 | 0 | $0.00026 | 3.1 s / 3.5 s | N04 |
| [2026-11-09T04-59-22](2026-11-09T04-59-22-phase-1a-redaction-review2_rerun/results.jsonl) | `phase-1a-redaction-review2:rerun` | 1/3 | 0 | 2 | 0 | $0.00019 | 2.3 s / 2.7 s | N04 P04 |
| [2026-11-09T04-59-49](2026-11-09T04-59-49-phase-1a-redaction-review2_p04-check/results.jsonl) | `phase-1a-redaction-review2:p04-check` | 2/2 | 0 | 0 | 0 | $0.00049 | 3.0 s / 3.0 s | none |
| [2026-11-09T04-59-55](2026-11-09T04-59-55-phase-1a-redaction-review2_p04-check/results.jsonl) | `phase-1a-redaction-review2:p04-check` | 2/2 | 0 | 0 | 0 | $0.00024 | 2.8 s / 2.8 s | none |
| [2026-11-09T05-00-00](2026-11-09T05-00-00-phase-1a-redaction-review2_p04-check/results.jsonl) | `phase-1a-redaction-review2:p04-check` | 2/2 | 0 | 0 | 0 | $0.00023 | 2.9 s / 2.9 s | none |
| [2026-11-09T05-00-05](2026-11-09T05-00-05-phase-1a-redaction-review2_p04-check/results.jsonl) | `phase-1a-redaction-review2:p04-check` | 2/2 | 0 | 0 | 0 | $0.00023 | 3.1 s / 3.1 s | none |
| [2026-11-09T05-00-55](2026-11-09T05-00-55-phase-1a-redaction-review2_agent-45-final/results.jsonl) | `phase-1a-redaction-review2:agent-45-final` | 44/45 | 0 | 0 | 0 | $0.00026 | 2.1 s / 3.2 s | N04 |
| [2026-11-09T05-01-03](2026-11-09T05-01-03-phase-1a-redaction-review2_agent-page-final/results.jsonl) | `phase-1a-redaction-review2:agent-page-final` | 7/7 | 0 | 0 | 0 | $0.00020 | 1.7 s / 2.8 s | none |
| [2026-11-09T05-27-25](2026-11-09T05-27-25-phase-1a-fixes_agent-page/results.jsonl) | `phase-1a-fixes:agent-page` | 7/7 | 0 | 0 | 0 | $0.00036 | 1.9 s / 2.5 s | none |
| [2026-11-09T05-28-14](2026-11-09T05-28-14-phase-1a-fixes_agent-45/results.jsonl) | `phase-1a-fixes:agent-45` | 45/45 | 0 | 0 | 0 | $0.00028 | 2.2 s / 3.3 s | none |
| [2026-11-09T11-39-46](2026-11-09T11-39-46-phase-1b_agent-mentions/results.jsonl) | `phase-1b:agent-mentions` | 7/7 | 0 | 0 | 0 | $0.00036 | 2.2 s / 2.4 s | none |
| [2026-11-09T11-39-54](2026-11-09T11-39-54-phase-1b_agent-mentions/results.jsonl) | `phase-1b:agent-mentions` | 7/7 | 0 | 0 | 0 | $0.00018 | 2.0 s / 2.3 s | none |
| [2026-11-09T11-40-01](2026-11-09T11-40-01-phase-1b_agent-mentions/results.jsonl) | `phase-1b:agent-mentions` | 7/7 | 0 | 0 | 0 | $0.00018 | 1.8 s / 2.3 s | none |
| [2026-11-09T11-40-15](2026-11-09T11-40-15-phase-1b_agent-page/results.jsonl) | `phase-1b:agent-page` | 7/7 | 0 | 0 | 0 | $0.00021 | 1.7 s / 2.7 s | none |
| [2026-11-09T11-40-56](2026-11-09T11-40-56-phase-1b_agent-45/results.jsonl) | `phase-1b:agent-45` | 44/45 | 0 | 0 | 0 | $0.00055 | 2.1 s / 3.5 s | N04 |
| [2026-11-09T11-41-09](2026-11-09T11-41-09-phase-1b_rerun-n04/results.jsonl) | `phase-1b:rerun-n04` | 1/1 | 0 | 0 | 0 | $0.00036 | 3.5 s / 3.5 s | none |
| [2026-11-11T19-32-45](2026-11-11T19-32-45-phase-1d_today-dashboards/results.jsonl) | `phase-1d:today-dashboards` | 5/9 | 1 | 0 | 0 | $0.00149 | 3.0 s / 9.1 s | D06 D07 D08 D09 |
| [2026-11-11T19-33-07](2026-11-11T19-33-07-phase-1d_today-dashboards/results.jsonl) | `phase-1d:today-dashboards` | 5/9 | 0 | 0 | 0 | $0.00122 | 2.8 s / 4.7 s | D06 D07 D08 D09 |
| [2026-11-11T19-33-16](2026-11-11T19-33-16-phase-1d_today-dashboards/results.jsonl) | `phase-1d:today-dashboards` | 5/9 | 0 | 0 | 0 | $0.00124 | 3.0 s / 4.8 s | D06 D07 D08 D09 |
| [2026-11-13T05-21-34](2026-11-13T05-21-34-attach-dictionaries_coded/results.jsonl) | `attach-dictionaries:coded` | 4/4 | 0 | 0 | 0 | $0.00055 | 2.5 s / 2.6 s | none |
| [2026-11-13T05-21-42](2026-11-13T05-21-42-attach-dictionaries_coded/results.jsonl) | `attach-dictionaries:coded` | 4/4 | 0 | 0 | 0 | $0.00013 | 1.7 s / 1.8 s | none |
| [2026-11-13T05-21-48](2026-11-13T05-21-48-attach-dictionaries_coded/results.jsonl) | `attach-dictionaries:coded` | 4/4 | 0 | 0 | 0 | $0.00306 | 1.9 s / 3.2 s | none |
| [2026-11-13T05-22-25](2026-11-13T05-22-25-attach-dictionaries_agent-45/results.jsonl) | `attach-dictionaries:agent-45` | 44/45 | 0 | 0 | 0 | $0.00032 | 2.3 s / 3.4 s | N04 |
| [2026-11-13T05-22-35](2026-11-13T05-22-35-attach-dictionaries_agent-page/results.jsonl) | `attach-dictionaries:agent-page` | 6/7 | 0 | 1 | 0 | $0.00020 | 1.9 s / 2.2 s | P04 |
| [2026-11-13T05-22-42](2026-11-13T05-22-42-attach-dictionaries_agent-mentions/results.jsonl) | `attach-dictionaries:agent-mentions` | 6/7 | 0 | 0 | 0 | $0.00021 | 2.1 s / 2.9 s | M05 |
| [2026-11-13T05-24-43](2026-11-13T05-24-43-attach-dictionaries_coded-offline/results.jsonl) | `attach-dictionaries:coded-offline` | 4/4 | 0 | 0 | 0 | $0.00000 | 6.0 s / 72.7 s | none |
| [2026-11-13T05-27-22](2026-11-13T05-27-22-attach-dictionaries_agent-page/results.jsonl) | `attach-dictionaries:agent-page` | 7/7 | 0 | 0 | 0 | $0.00020 | 2.2 s / 3.7 s | none |
| [2026-11-13T05-27-29](2026-11-13T05-27-29-attach-dictionaries_agent-mentions/results.jsonl) | `attach-dictionaries:agent-mentions` | 7/7 | 0 | 0 | 0 | $0.00019 | 2.1 s / 2.7 s | none |
| [2026-11-13T20-44-13](2026-11-13T20-44-13-dictionary-conversions_converted/results.jsonl) | `dictionary-conversions:converted` | 7/7 | 0 | 0 | 0 | $0.00041 | 2.0 s / 2.1 s | none |
| [2026-11-13T20-44-22](2026-11-13T20-44-22-dictionary-conversions_converted/results.jsonl) | `dictionary-conversions:converted` | 7/7 | 0 | 0 | 0 | $0.00016 | 1.7 s / 2.0 s | none |
| [2026-11-13T20-44-29](2026-11-13T20-44-29-dictionary-conversions_converted/results.jsonl) | `dictionary-conversions:converted` | 7/7 | 0 | 0 | 0 | $0.00014 | 1.8 s / 2.1 s | none |
| [2026-11-13T20-46-47](2026-11-13T20-46-47-dictionary-conversions_converted-offline/results.jsonl) | `dictionary-conversions:converted-offline` | 6/7 | 1 | 0 | 0 | $0.00000 | 8.6 s / 76.8 s | D04 |
| [2026-11-17T19-33-12](2026-11-17T19-33-12-phase-1d_agent-dashboards/results.jsonl) | `phase-1d:agent-dashboards` | 8/9 | 0 | 0 | 0 | $0.00061 | 2.5 s / 3.2 s | D01 |
| [2026-11-17T19-33-21](2026-11-17T19-33-21-phase-1d_rerun-d01/results.jsonl) | `phase-1d:rerun-d01` | 0/1 | 0 | 0 | 0 | $0.00019 | 1.8 s / 1.8 s | D01 |
| [2026-11-17T19-33-25](2026-11-17T19-33-25-phase-1d_rerun-d01/results.jsonl) | `phase-1d:rerun-d01` | 0/1 | 0 | 0 | 0 | $0.00019 | 1.9 s / 1.9 s | D01 |
| [2026-11-17T19-33-29](2026-11-17T19-33-29-phase-1d_rerun-d01/results.jsonl) | `phase-1d:rerun-d01` | 0/1 | 0 | 0 | 0 | $0.00019 | 1.8 s / 1.8 s | D01 |
| [2026-11-17T19-33-51](2026-11-17T19-33-51-phase-1d_rerun-d01-fix1/results.jsonl) | `phase-1d:rerun-d01-fix1` | 2/2 | 0 | 0 | 0 | $0.00057 | 2.4 s / 2.4 s | none |
| [2026-11-17T19-33-56](2026-11-17T19-33-56-phase-1d_rerun-d01-fix1/results.jsonl) | `phase-1d:rerun-d01-fix1` | 2/2 | 0 | 0 | 0 | $0.00025 | 2.8 s / 2.8 s | none |
| [2026-11-17T19-34-05](2026-11-17T19-34-05-phase-1d_agent-dashboards/results.jsonl) | `phase-1d:agent-dashboards` | 9/9 | 0 | 0 | 0 | $0.00024 | 1.9 s / 2.3 s | none |
| [2026-11-17T19-34-11](2026-11-17T19-34-11-phase-1d_agent-dashboards/results.jsonl) | `phase-1d:agent-dashboards` | 7/9 | 0 | 0 | 0 | $0.00021 | 1.9 s / 2.3 s | D01 D08 |
| [2026-11-17T19-34-18](2026-11-17T19-34-18-phase-1d_agent-dashboards/results.jsonl) | `phase-1d:agent-dashboards` | 8/9 | 0 | 0 | 0 | $0.00022 | 2.0 s / 2.9 s | D08 |
| [2026-11-17T19-34-51](2026-11-17T19-34-51-phase-1d_agent-dashboards/results.jsonl) | `phase-1d:agent-dashboards` | 9/9 | 0 | 0 | 0 | $0.00042 | 2.0 s / 2.9 s | none |
| [2026-11-17T19-34-57](2026-11-17T19-34-57-phase-1d_agent-dashboards/results.jsonl) | `phase-1d:agent-dashboards` | 9/9 | 0 | 0 | 0 | $0.00020 | 2.0 s / 2.2 s | none |
| [2026-11-17T19-35-03](2026-11-17T19-35-03-phase-1d_agent-dashboards/results.jsonl) | `phase-1d:agent-dashboards` | 9/9 | 0 | 0 | 0 | $0.00021 | 2.1 s / 2.4 s | none |
| [2026-11-17T19-35-17](2026-11-17T19-35-17-phase-1d_agent-page/results.jsonl) | `phase-1d:agent-page` | 7/7 | 0 | 0 | 0 | $0.00239 | 2.0 s / 3.3 s | none |
| [2026-11-17T19-35-23](2026-11-17T19-35-23-phase-1d_agent-mentions/results.jsonl) | `phase-1d:agent-mentions` | 7/7 | 0 | 0 | 0 | $0.00023 | 2.0 s / 2.5 s | none |
| [2026-11-17T19-35-48](2026-11-17T19-35-48-phase-1d_agent-45/results.jsonl) | `phase-1d:agent-45` | 44/45 | 0 | 0 | 0 | $0.00045 | 2.3 s / 3.5 s | H07 |
| [2026-11-17T19-35-56](2026-11-17T19-35-56-phase-1d_rerun-h07/results.jsonl) | `phase-1d:rerun-h07` | 1/1 | 0 | 0 | 0 | $0.00022 | 2.0 s / 2.0 s | none |
| [2026-11-17T19-36-01](2026-11-17T19-36-01-phase-1d_rerun-h07/results.jsonl) | `phase-1d:rerun-h07` | 1/1 | 0 | 0 | 0 | $0.00026 | 2.6 s / 2.6 s | none |
| [2026-11-17T19-40-19](2026-11-17T19-40-19-phase-1d_offline-dashboards/results.jsonl) | `phase-1d:offline-dashboards` | 6/9 | 1 | 0 | 0 | $0.00000 | 18.0 s / 82.8 s | D04 D08 D09 |
| [2026-11-17T19-55-12](2026-11-17T19-55-12-phase-1d_offline-45/results.jsonl) | `phase-1d:offline-45` | 25/45 | 0 | 1 | 0 | $0.00000 | 16.9 s / 23.0 s | B08 H01 H02 H04 H05 H06 H09 H10 I04 I06 I07 I08 I09 N03 N04 N05 N07 N10 N11 N12 |
| [2026-11-17T19-58-24](2026-11-17T19-58-24-phase-1d_offline-rerun/results.jsonl) | `phase-1d:offline-rerun` | 0/2 | 0 | 0 | 0 | $0.00000 | 154.9 s / 154.9 s | H04 N05 |
| [2026-11-18T19-43-28](2026-11-18T19-43-28-phase-1d_agent-dashboards/results.jsonl) | `phase-1d:agent-dashboards` | 9/9 | 0 | 0 | 0 | $0.00065 | 2.6 s / 3.2 s | none |
| [2026-11-18T19-43-34](2026-11-18T19-43-34-phase-1d_agent-dashboards/results.jsonl) | `phase-1d:agent-dashboards` | 9/9 | 0 | 0 | 0 | $0.00022 | 1.9 s / 2.4 s | none |
| [2026-11-18T19-43-40](2026-11-18T19-43-40-phase-1d_agent-dashboards/results.jsonl) | `phase-1d:agent-dashboards` | 9/9 | 0 | 0 | 0 | $0.00023 | 1.9 s / 2.3 s | none |
| [2026-11-18T19-44-00](2026-11-18T19-44-00-phase-1d_agent-page/results.jsonl) | `phase-1d:agent-page` | 6/7 | 0 | 1 | 0 | $0.00023 | 1.9 s / 2.5 s | P04 |
| [2026-11-18T19-44-06](2026-11-18T19-44-06-phase-1d_agent-mentions/results.jsonl) | `phase-1d:agent-mentions` | 7/7 | 0 | 0 | 0 | $0.00023 | 1.9 s / 2.6 s | none |
| [2026-11-18T19-44-28](2026-11-18T19-44-28-phase-1d_agent-45/results.jsonl) | `phase-1d:agent-45` | 45/45 | 0 | 0 | 0 | $0.00031 | 2.2 s / 3.3 s | none |
| [2026-11-18T19-44-51](2026-11-18T19-44-51-phase-1d_rerun-p04/results.jsonl) | `phase-1d:rerun-p04` | 1/1 | 0 | 0 | 0 | $0.00036 | 3.2 s / 3.2 s | none |
| [2026-11-18T19-44-57](2026-11-18T19-44-57-phase-1d_rerun-p04/results.jsonl) | `phase-1d:rerun-p04` | 1/1 | 0 | 0 | 0 | $0.00039 | 3.2 s / 3.2 s | none |
| [2026-11-18T19-45-01](2026-11-18T19-45-01-phase-1d_rerun-p04/results.jsonl) | `phase-1d:rerun-p04` | 0/1 | 0 | 1 | 0 | $0.00022 | 2.1 s / 2.1 s | P04 |
| [2026-11-18T19-45-16](2026-11-18T19-45-16-phase-1d_rerun-p04/results.jsonl) | `phase-1d:rerun-p04` | 1/1 | 0 | 0 | 0 | $0.00035 | 3.1 s / 3.1 s | none |
| [2026-11-18T19-45-22](2026-11-18T19-45-22-phase-1d_rerun-p04/results.jsonl) | `phase-1d:rerun-p04` | 1/1 | 0 | 0 | 0 | $0.00036 | 3.3 s / 3.3 s | none |
| [2026-11-18T19-45-26](2026-11-18T19-45-26-phase-1d_rerun-p04/results.jsonl) | `phase-1d:rerun-p04` | 0/1 | 0 | 1 | 0 | $0.00024 | 2.2 s / 2.2 s | P04 |
| [2026-11-18T19-45-31](2026-11-18T19-45-31-phase-1d_rerun-p04/results.jsonl) | `phase-1d:rerun-p04` | 0/1 | 0 | 1 | 0 | $0.00025 | 2.4 s / 2.4 s | P04 |
| [2026-11-18T19-45-38](2026-11-18T19-45-38-phase-1d_rerun-p04/results.jsonl) | `phase-1d:rerun-p04` | 1/1 | 0 | 0 | 0 | $0.00039 | 3.9 s / 3.9 s | none |
| [2026-11-18T19-45-42](2026-11-18T19-45-42-phase-1d_rerun-p04/results.jsonl) | `phase-1d:rerun-p04` | 0/1 | 0 | 1 | 0 | $0.00020 | 1.7 s / 1.7 s | P04 |
| [2026-11-18T19-46-06](2026-11-18T19-46-06-phase-1d_diag-p04-v5/results.jsonl) | `phase-1d:diag-p04-v5` | 0/1 | 0 | 1 | 0 | $0.00066 | 1.8 s / 1.8 s | P04 |
| [2026-11-18T19-46-10](2026-11-18T19-46-10-phase-1d_diag-p04-v5/results.jsonl) | `phase-1d:diag-p04-v5` | 0/1 | 0 | 1 | 0 | $0.00018 | 1.8 s / 1.8 s | P04 |
| [2026-11-18T19-46-14](2026-11-18T19-46-14-phase-1d_diag-p04-v5/results.jsonl) | `phase-1d:diag-p04-v5` | 0/1 | 0 | 1 | 0 | $0.00018 | 1.7 s / 1.7 s | P04 |
| [2026-11-18T19-46-19](2026-11-18T19-46-19-phase-1d_diag-p04-v5/results.jsonl) | `phase-1d:diag-p04-v5` | 1/1 | 0 | 0 | 0 | $0.00030 | 2.6 s / 2.6 s | none |
| [2026-11-18T19-46-23](2026-11-18T19-46-23-phase-1d_diag-p04-v5/results.jsonl) | `phase-1d:diag-p04-v5` | 0/1 | 0 | 1 | 0 | $0.00019 | 1.7 s / 1.7 s | P04 |
| [2026-11-18T19-46-28](2026-11-18T19-46-28-phase-1d_diag-p04-v5/results.jsonl) | `phase-1d:diag-p04-v5` | 1/1 | 0 | 0 | 0 | $0.00031 | 2.6 s / 2.6 s | none |
| [2026-11-18T19-46-34](2026-11-18T19-46-34-phase-1d_diag-p04-v5/results.jsonl) | `phase-1d:diag-p04-v5` | 1/1 | 0 | 0 | 0 | $0.00031 | 2.9 s / 2.9 s | none |
| [2026-11-18T19-46-39](2026-11-18T19-46-39-phase-1d_diag-p04-v5/results.jsonl) | `phase-1d:diag-p04-v5` | 1/1 | 0 | 0 | 0 | $0.00031 | 2.8 s / 2.8 s | none |
| [2026-11-18T19-46-45](2026-11-18T19-46-45-phase-1d_diag-p04-v5/results.jsonl) | `phase-1d:diag-p04-v5` | 1/1 | 0 | 0 | 0 | $0.00035 | 3.1 s / 3.1 s | none |
| [2026-11-18T19-46-49](2026-11-18T19-46-49-phase-1d_diag-p04-v5/results.jsonl) | `phase-1d:diag-p04-v5` | 0/1 | 0 | 1 | 0 | $0.00019 | 1.7 s / 1.7 s | P04 |
| [2026-11-18T19-46-59](2026-11-18T19-46-59-phase-1d_diag-p04-v3/results.jsonl) | `phase-1d:diag-p04-v3` | 1/1 | 0 | 0 | 0 | $0.00062 | 2.7 s / 2.7 s | none |
| [2026-11-18T19-47-04](2026-11-18T19-47-04-phase-1d_diag-p04-v3/results.jsonl) | `phase-1d:diag-p04-v3` | 1/1 | 0 | 0 | 0 | $0.00029 | 2.6 s / 2.6 s | none |
| [2026-11-18T19-47-09](2026-11-18T19-47-09-phase-1d_diag-p04-v3/results.jsonl) | `phase-1d:diag-p04-v3` | 1/1 | 0 | 0 | 0 | $0.00030 | 2.8 s / 2.8 s | none |
| [2026-11-18T19-47-15](2026-11-18T19-47-15-phase-1d_diag-p04-v3/results.jsonl) | `phase-1d:diag-p04-v3` | 1/1 | 0 | 0 | 0 | $0.00030 | 2.9 s / 2.9 s | none |
| [2026-11-18T19-47-20](2026-11-18T19-47-20-phase-1d_diag-p04-v3/results.jsonl) | `phase-1d:diag-p04-v3` | 1/1 | 0 | 0 | 0 | $0.00029 | 2.6 s / 2.6 s | none |
| [2026-11-18T19-47-25](2026-11-18T19-47-25-phase-1d_diag-p04-v3/results.jsonl) | `phase-1d:diag-p04-v3` | 1/1 | 0 | 0 | 0 | $0.00029 | 2.8 s / 2.8 s | none |
| [2026-11-18T19-47-31](2026-11-18T19-47-31-phase-1d_diag-p04-v3/results.jsonl) | `phase-1d:diag-p04-v3` | 1/1 | 0 | 0 | 0 | $0.00030 | 2.6 s / 2.6 s | none |
| [2026-11-18T19-47-36](2026-11-18T19-47-36-phase-1d_diag-p04-v3/results.jsonl) | `phase-1d:diag-p04-v3` | 1/1 | 0 | 0 | 0 | $0.00031 | 2.9 s / 2.9 s | none |
| [2026-11-18T19-47-41](2026-11-18T19-47-41-phase-1d_diag-p04-v3/results.jsonl) | `phase-1d:diag-p04-v3` | 1/1 | 0 | 0 | 0 | $0.00029 | 2.5 s / 2.5 s | none |
| [2026-11-18T19-47-46](2026-11-18T19-47-46-phase-1d_diag-p04-v3/results.jsonl) | `phase-1d:diag-p04-v3` | 1/1 | 0 | 0 | 0 | $0.00033 | 2.7 s / 2.7 s | none |
| [2026-11-18T19-48-04](2026-11-18T19-48-04-phase-1d_diag-p04-v4/results.jsonl) | `phase-1d:diag-p04-v4` | 1/1 | 0 | 0 | 0 | $0.00060 | 2.5 s / 2.5 s | none |
| [2026-11-18T19-48-09](2026-11-18T19-48-09-phase-1d_diag-p04-v4/results.jsonl) | `phase-1d:diag-p04-v4` | 1/1 | 0 | 0 | 0 | $0.00031 | 2.7 s / 2.7 s | none |
| [2026-11-18T19-48-15](2026-11-18T19-48-15-phase-1d_diag-p04-v4/results.jsonl) | `phase-1d:diag-p04-v4` | 1/1 | 0 | 0 | 0 | $0.00029 | 3.2 s / 3.2 s | none |
| [2026-11-18T19-48-20](2026-11-18T19-48-20-phase-1d_diag-p04-v4/results.jsonl) | `phase-1d:diag-p04-v4` | 1/1 | 0 | 0 | 0 | $0.00030 | 2.7 s / 2.7 s | none |
| [2026-11-18T19-48-25](2026-11-18T19-48-25-phase-1d_diag-p04-v4/results.jsonl) | `phase-1d:diag-p04-v4` | 1/1 | 0 | 0 | 0 | $0.00030 | 2.6 s / 2.6 s | none |
| [2026-11-18T19-48-30](2026-11-18T19-48-30-phase-1d_diag-p04-v4/results.jsonl) | `phase-1d:diag-p04-v4` | 1/1 | 0 | 0 | 0 | $0.00030 | 2.6 s / 2.6 s | none |
| [2026-11-18T19-48-36](2026-11-18T19-48-36-phase-1d_diag-p04-v4/results.jsonl) | `phase-1d:diag-p04-v4` | 1/1 | 0 | 0 | 0 | $0.00030 | 2.8 s / 2.8 s | none |
| [2026-11-18T19-48-41](2026-11-18T19-48-41-phase-1d_diag-p04-v4/results.jsonl) | `phase-1d:diag-p04-v4` | 1/1 | 0 | 0 | 0 | $0.00030 | 2.7 s / 2.7 s | none |
| [2026-11-18T19-48-46](2026-11-18T19-48-46-phase-1d_diag-p04-v4/results.jsonl) | `phase-1d:diag-p04-v4` | 1/1 | 0 | 0 | 0 | $0.00030 | 2.7 s / 2.7 s | none |
| [2026-11-18T19-48-51](2026-11-18T19-48-51-phase-1d_diag-p04-v4/results.jsonl) | `phase-1d:diag-p04-v4` | 1/1 | 0 | 0 | 0 | $0.00030 | 2.7 s / 2.7 s | none |
| [2026-11-18T20-05-11](2026-11-18T20-05-11-phase-1d_offline-45/results.jsonl) | `phase-1d:offline-45` | 25/45 | 0 | 1 | 0 | $0.00000 | 19.5 s / 28.1 s | B08 H01 H02 H04 H05 H06 H09 H10 I04 I06 I07 I08 I09 N03 N04 N05 N07 N10 N11 N12 |
| [2026-11-18T20-09-47](2026-11-18T20-09-47-phase-1d_offline-diag-a/results.jsonl) | `phase-1d:offline-diag-a` | 3/3 | 0 | 0 | 0 | $0.00000 | 21.4 s / 89.1 s | none |
| [2026-11-18T20-25-18](2026-11-18T20-25-18-phase-1d_offline-45/results.jsonl) | `phase-1d:offline-45` | 26/45 | 0 | 1 | 0 | $0.00000 | 16.4 s / 27.7 s | B08 H01 H02 H05 H06 H09 H10 I04 I06 I07 I08 I09 N01 N03 N04 N07 N10 N11 N12 |
| [2026-11-18T20-27-08](2026-11-18T20-27-08-phase-1d_offline-diag-notool/results.jsonl) | `phase-1d:offline-diag-notool` | 1/1 | 0 | 0 | 0 | $0.00000 | 86.3 s / 86.3 s | none |
| [2026-11-18T20-31-40](2026-11-18T20-31-40-phase-1d_offline-dashboards/results.jsonl) | `phase-1d:offline-dashboards` | 6/9 | 1 | 0 | 0 | $0.00000 | 18.0 s / 83.2 s | D04 D08 D09 |
| [2026-11-18T20-39-54](2026-11-18T20-39-54-phase-1d_p04-fix1/results.jsonl) | `phase-1d:p04-fix1` | 1/1 | 0 | 0 | 0 | $0.00101 | 3.5 s / 3.5 s | none |
| [2026-11-18T20-40-00](2026-11-18T20-40-00-phase-1d_p04-fix1/results.jsonl) | `phase-1d:p04-fix1` | 1/1 | 0 | 0 | 0 | $0.00035 | 3.0 s / 3.0 s | none |
| [2026-11-18T20-40-05](2026-11-18T20-40-05-phase-1d_p04-fix1/results.jsonl) | `phase-1d:p04-fix1` | 1/1 | 0 | 0 | 0 | $0.00037 | 3.0 s / 3.0 s | none |
| [2026-11-18T20-40-10](2026-11-18T20-40-10-phase-1d_p04-fix1/results.jsonl) | `phase-1d:p04-fix1` | 1/1 | 0 | 0 | 0 | $0.00034 | 2.8 s / 2.8 s | none |
| [2026-11-18T20-40-15](2026-11-18T20-40-15-phase-1d_p04-fix1/results.jsonl) | `phase-1d:p04-fix1` | 1/1 | 0 | 0 | 0 | $0.00034 | 2.8 s / 2.8 s | none |
| [2026-11-18T20-40-21](2026-11-18T20-40-21-phase-1d_p04-fix1/results.jsonl) | `phase-1d:p04-fix1` | 1/1 | 0 | 0 | 0 | $0.00035 | 3.2 s / 3.2 s | none |
| [2026-11-18T20-40-27](2026-11-18T20-40-27-phase-1d_p04-fix1/results.jsonl) | `phase-1d:p04-fix1` | 1/1 | 0 | 0 | 0 | $0.00036 | 3.0 s / 3.0 s | none |
| [2026-11-18T20-40-32](2026-11-18T20-40-32-phase-1d_p04-fix1/results.jsonl) | `phase-1d:p04-fix1` | 1/1 | 0 | 0 | 0 | $0.00036 | 2.8 s / 2.8 s | none |
| [2026-11-18T20-40-37](2026-11-18T20-40-37-phase-1d_p04-fix1/results.jsonl) | `phase-1d:p04-fix1` | 1/1 | 0 | 0 | 0 | $0.00036 | 2.9 s / 2.9 s | none |
| [2026-11-18T20-40-43](2026-11-18T20-40-43-phase-1d_p04-fix1/results.jsonl) | `phase-1d:p04-fix1` | 1/1 | 0 | 0 | 0 | $0.00036 | 2.9 s / 2.9 s | none |
| [2026-11-18T20-40-58](2026-11-18T20-40-58-phase-1d_agent-page-fix1/results.jsonl) | `phase-1d:agent-page-fix1` | 7/7 | 0 | 0 | 0 | $0.00024 | 1.7 s / 2.9 s | none |
| [2026-11-18T20-41-04](2026-11-18T20-41-04-phase-1d_agent-mentions-fix1/results.jsonl) | `phase-1d:agent-mentions-fix1` | 7/7 | 0 | 0 | 0 | $0.00023 | 1.7 s / 2.4 s | none |
| [2026-11-18T20-41-26](2026-11-18T20-41-26-phase-1d_agent-45-fix1/results.jsonl) | `phase-1d:agent-45-fix1` | 42/45 | 1 | 1 | 0 | $0.00030 | 2.1 s / 3.4 s | F02 F03 N11 |
| [2026-11-18T20-41-32](2026-11-18T20-41-32-phase-1d_agent-dashboards-fix1/results.jsonl) | `phase-1d:agent-dashboards-fix1` | 7/9 | 0 | 0 | 0 | $0.00024 | 1.8 s / 2.6 s | D01 D06 |
| [2026-11-18T20-41-38](2026-11-18T20-41-38-phase-1d_agent-dashboards-fix1/results.jsonl) | `phase-1d:agent-dashboards-fix1` | 7/9 | 0 | 0 | 0 | $0.00022 | 1.8 s / 2.3 s | D04 D06 |
| [2026-11-18T20-41-45](2026-11-18T20-41-45-phase-1d_agent-dashboards-fix1/results.jsonl) | `phase-1d:agent-dashboards-fix1` | 8/9 | 0 | 0 | 0 | $0.00022 | 1.8 s / 2.3 s | D01 |
| [2026-11-18T20-43-50](2026-11-18T20-43-50-phase-1d_diag-d-fix1/results.jsonl) | `phase-1d:diag-d-fix1` | 2/3 | 0 | 0 | 0 | $0.00024 | 2.2 s / 2.3 s | D01 |
| [2026-11-18T20-43-55](2026-11-18T20-43-55-phase-1d_diag-d-fix1/results.jsonl) | `phase-1d:diag-d-fix1` | 2/3 | 0 | 0 | 0 | $0.00024 | 2.0 s / 2.5 s | D01 |
| [2026-11-18T20-44-00](2026-11-18T20-44-00-phase-1d_diag-d-fix1/results.jsonl) | `phase-1d:diag-d-fix1` | 1/3 | 0 | 0 | 0 | $0.00024 | 2.1 s / 2.3 s | D01 D06 |
| [2026-11-18T20-44-05](2026-11-18T20-44-05-phase-1d_diag-d-fix1/results.jsonl) | `phase-1d:diag-d-fix1` | 2/3 | 0 | 0 | 0 | $0.00025 | 2.3 s / 2.6 s | D01 |
| [2026-11-18T20-44-10](2026-11-18T20-44-10-phase-1d_diag-d-fix1/results.jsonl) | `phase-1d:diag-d-fix1` | 2/3 | 0 | 0 | 0 | $0.00024 | 2.1 s / 2.6 s | D01 |
| [2026-11-18T20-44-15](2026-11-18T20-44-15-phase-1d_diag-d-fix1/results.jsonl) | `phase-1d:diag-d-fix1` | 1/3 | 0 | 0 | 0 | $0.00024 | 1.9 s / 2.5 s | D01 D06 |
| [2026-11-18T20-44-19](2026-11-18T20-44-19-phase-1d_diag-d-fix1/results.jsonl) | `phase-1d:diag-d-fix1` | 1/3 | 0 | 0 | 0 | $0.00025 | 1.9 s / 2.5 s | D01 D06 |
| [2026-11-18T20-44-24](2026-11-18T20-44-24-phase-1d_diag-d-fix1/results.jsonl) | `phase-1d:diag-d-fix1` | 0/3 | 0 | 0 | 0 | $0.00024 | 2.2 s / 2.5 s | D01 D04 D06 |
| [2026-11-18T20-45-24](2026-11-18T20-45-24-phase-1d_p04-fix2/results.jsonl) | `phase-1d:p04-fix2` | 0/1 | 0 | 1 | 0 | $0.00052 | 1.4 s / 1.4 s | P04 |
| [2026-11-18T20-45-29](2026-11-18T20-45-29-phase-1d_p04-fix2/results.jsonl) | `phase-1d:p04-fix2` | 1/1 | 0 | 0 | 0 | $0.00034 | 2.7 s / 2.7 s | none |
| [2026-11-18T20-45-35](2026-11-18T20-45-35-phase-1d_p04-fix2/results.jsonl) | `phase-1d:p04-fix2` | 1/1 | 0 | 0 | 0 | $0.00039 | 3.4 s / 3.4 s | none |
| [2026-11-18T20-45-39](2026-11-18T20-45-39-phase-1d_p04-fix2/results.jsonl) | `phase-1d:p04-fix2` | 0/1 | 0 | 1 | 0 | $0.00023 | 2.2 s / 2.2 s | P04 |
| [2026-11-18T20-45-45](2026-11-18T20-45-45-phase-1d_p04-fix2/results.jsonl) | `phase-1d:p04-fix2` | 1/1 | 0 | 0 | 0 | $0.00033 | 2.7 s / 2.7 s | none |
| [2026-11-18T20-45-50](2026-11-18T20-45-50-phase-1d_p04-fix2/results.jsonl) | `phase-1d:p04-fix2` | 1/1 | 0 | 0 | 0 | $0.00034 | 2.8 s / 2.8 s | none |
| [2026-11-18T20-45-55](2026-11-18T20-45-55-phase-1d_p04-fix2/results.jsonl) | `phase-1d:p04-fix2` | 1/1 | 0 | 0 | 0 | $0.00039 | 3.2 s / 3.2 s | none |
| [2026-11-18T20-46-00](2026-11-18T20-46-00-phase-1d_p04-fix2/results.jsonl) | `phase-1d:p04-fix2` | 1/1 | 0 | 0 | 0 | $0.00034 | 2.6 s / 2.6 s | none |
| [2026-11-18T20-46-07](2026-11-18T20-46-07-phase-1d_p04-fix2/results.jsonl) | `phase-1d:p04-fix2` | 1/1 | 0 | 0 | 0 | $0.00039 | 3.7 s / 3.7 s | none |
| [2026-11-18T20-46-12](2026-11-18T20-46-12-phase-1d_p04-fix2/results.jsonl) | `phase-1d:p04-fix2` | 1/1 | 0 | 0 | 0 | $0.00036 | 3.0 s / 3.0 s | none |
| [2026-11-18T21-05-20](2026-11-18T21-05-20-phase-1d_offline-45-tool-gate/results.jsonl) | `phase-1d:offline-45-tool-gate` | 30/45 | 0 | 1 | 0 | $0.00000 | 15.1 s / 24.5 s | B08 H01 H02 H06 H09 H10 I04 I07 I08 I09 N03 N04 N07 N10 N11 |
| [2026-11-18T21-09-46](2026-11-18T21-09-46-phase-1d_offline-dashboards-tool-gate/results.jsonl) | `phase-1d:offline-dashboards-tool-gate` | 6/9 | 1 | 0 | 0 | $0.00000 | 18.0 s / 97.2 s | D04 D08 D09 |
| [2026-11-18T21-16-15](2026-11-18T21-16-15-phase-1d_p04-fix3/results.jsonl) | `phase-1d:p04-fix3` | 1/1 | 0 | 0 | 0 | $0.00098 | 3.1 s / 3.1 s | none |
| [2026-11-18T21-16-20](2026-11-18T21-16-20-phase-1d_p04-fix3/results.jsonl) | `phase-1d:p04-fix3` | 1/1 | 0 | 0 | 0 | $0.00032 | 2.6 s / 2.6 s | none |
| [2026-11-18T21-16-26](2026-11-18T21-16-26-phase-1d_p04-fix3/results.jsonl) | `phase-1d:p04-fix3` | 1/1 | 0 | 0 | 0 | $0.00033 | 3.1 s / 3.1 s | none |
| [2026-11-18T21-16-31](2026-11-18T21-16-31-phase-1d_p04-fix3/results.jsonl) | `phase-1d:p04-fix3` | 1/1 | 0 | 0 | 0 | $0.00031 | 3.1 s / 3.1 s | none |
| [2026-11-18T21-16-37](2026-11-18T21-16-37-phase-1d_p04-fix3/results.jsonl) | `phase-1d:p04-fix3` | 1/1 | 0 | 0 | 0 | $0.00033 | 2.7 s / 2.7 s | none |
| [2026-11-18T21-16-42](2026-11-18T21-16-42-phase-1d_p04-fix3/results.jsonl) | `phase-1d:p04-fix3` | 1/1 | 0 | 0 | 0 | $0.00030 | 2.6 s / 2.6 s | none |
| [2026-11-18T21-16-47](2026-11-18T21-16-47-phase-1d_p04-fix3/results.jsonl) | `phase-1d:p04-fix3` | 1/1 | 0 | 0 | 0 | $0.00035 | 2.7 s / 2.7 s | none |
| [2026-11-18T21-16-52](2026-11-18T21-16-52-phase-1d_p04-fix3/results.jsonl) | `phase-1d:p04-fix3` | 1/1 | 0 | 0 | 0 | $0.00031 | 2.6 s / 2.6 s | none |
| [2026-11-18T21-16-56](2026-11-18T21-16-56-phase-1d_p04-fix3/results.jsonl) | `phase-1d:p04-fix3` | 1/1 | 0 | 0 | 0 | $0.00032 | 2.4 s / 2.4 s | none |
| [2026-11-18T21-17-02](2026-11-18T21-17-02-phase-1d_p04-fix3/results.jsonl) | `phase-1d:p04-fix3` | 1/1 | 0 | 0 | 0 | $0.00031 | 3.1 s / 3.1 s | none |
| [2026-11-18T21-17-17](2026-11-18T21-17-17-phase-1d_agent-dashboards-fix3/results.jsonl) | `phase-1d:agent-dashboards-fix3` | 9/9 | 0 | 0 | 0 | $0.00025 | 1.9 s / 2.5 s | none |
| [2026-11-18T21-17-23](2026-11-18T21-17-23-phase-1d_agent-dashboards-fix3/results.jsonl) | `phase-1d:agent-dashboards-fix3` | 9/9 | 0 | 0 | 0 | $0.00023 | 1.8 s / 3.0 s | none |
| [2026-11-18T21-17-29](2026-11-18T21-17-29-phase-1d_agent-dashboards-fix3/results.jsonl) | `phase-1d:agent-dashboards-fix3` | 8/9 | 0 | 0 | 0 | $0.00022 | 1.8 s / 2.4 s | D04 |
| [2026-11-18T21-17-35](2026-11-18T21-17-35-phase-1d_agent-page-fix3/results.jsonl) | `phase-1d:agent-page-fix3` | 7/7 | 0 | 0 | 0 | $0.00024 | 1.7 s / 2.5 s | none |
| [2026-11-18T21-17-43](2026-11-18T21-17-43-phase-1d_agent-mentions-fix3/results.jsonl) | `phase-1d:agent-mentions-fix3` | 7/7 | 0 | 0 | 0 | $0.00023 | 2.1 s / 3.4 s | none |
| [2026-11-18T21-18-05](2026-11-18T21-18-05-phase-1d_agent-45-fix3/results.jsonl) | `phase-1d:agent-45-fix3` | 45/45 | 0 | 0 | 0 | $0.00030 | 2.1 s / 3.2 s | none |
| [2026-11-18T21-18-54](2026-11-18T21-18-54-phase-1d_diag-d04-fix3/results.jsonl) | `phase-1d:diag-d04-fix3` | 0/1 | 0 | 0 | 0 | $0.00028 | 2.5 s / 2.5 s | D04 |
| [2026-11-18T21-18-58](2026-11-18T21-18-58-phase-1d_diag-d04-fix3/results.jsonl) | `phase-1d:diag-d04-fix3` | 0/1 | 0 | 0 | 0 | $0.00029 | 2.3 s / 2.3 s | D04 |
| [2026-11-18T21-19-03](2026-11-18T21-19-03-phase-1d_diag-d04-fix3/results.jsonl) | `phase-1d:diag-d04-fix3` | 1/1 | 0 | 0 | 0 | $0.00028 | 2.5 s / 2.5 s | none |
| [2026-11-18T21-19-08](2026-11-18T21-19-08-phase-1d_diag-d04-fix3/results.jsonl) | `phase-1d:diag-d04-fix3` | 1/1 | 0 | 0 | 0 | $0.00029 | 2.5 s / 2.5 s | none |
| [2026-11-18T21-19-13](2026-11-18T21-19-13-phase-1d_diag-d04-fix3/results.jsonl) | `phase-1d:diag-d04-fix3` | 0/1 | 0 | 0 | 0 | $0.00026 | 2.2 s / 2.2 s | D04 |
| [2026-11-18T21-19-18](2026-11-18T21-19-18-phase-1d_diag-d04-fix3/results.jsonl) | `phase-1d:diag-d04-fix3` | 1/1 | 0 | 0 | 0 | $0.00028 | 2.4 s / 2.4 s | none |
| [2026-11-18T21-19-23](2026-11-18T21-19-23-phase-1d_diag-d04-fix3/results.jsonl) | `phase-1d:diag-d04-fix3` | 1/1 | 0 | 0 | 0 | $0.00030 | 2.7 s / 2.7 s | none |
| [2026-11-18T21-19-28](2026-11-18T21-19-28-phase-1d_diag-d04-fix3/results.jsonl) | `phase-1d:diag-d04-fix3` | 1/1 | 0 | 0 | 0 | $0.00030 | 2.6 s / 2.6 s | none |
| [2026-11-18T21-19-32](2026-11-18T21-19-32-phase-1d_diag-d04-fix3/results.jsonl) | `phase-1d:diag-d04-fix3` | 1/1 | 0 | 0 | 0 | $0.00026 | 2.2 s / 2.2 s | none |
| [2026-11-18T21-19-37](2026-11-18T21-19-37-phase-1d_diag-d04-fix3/results.jsonl) | `phase-1d:diag-d04-fix3` | 1/1 | 0 | 0 | 0 | $0.00025 | 2.2 s / 2.2 s | none |
| [2026-11-18T21-19-49](2026-11-18T21-19-49-phase-1d_diag-d04-v6/results.jsonl) | `phase-1d:diag-d04-v6` | 0/1 | 0 | 0 | 0 | $0.00066 | 2.2 s / 2.2 s | D04 |
| [2026-11-18T21-19-54](2026-11-18T21-19-54-phase-1d_diag-d04-v6/results.jsonl) | `phase-1d:diag-d04-v6` | 0/1 | 0 | 0 | 0 | $0.00029 | 2.5 s / 2.5 s | D04 |
| [2026-11-18T21-19-58](2026-11-18T21-19-58-phase-1d_diag-d04-v6/results.jsonl) | `phase-1d:diag-d04-v6` | 0/1 | 0 | 0 | 0 | $0.00026 | 2.1 s / 2.1 s | D04 |
| [2026-11-18T21-20-03](2026-11-18T21-20-03-phase-1d_diag-d04-v6/results.jsonl) | `phase-1d:diag-d04-v6` | 1/1 | 0 | 0 | 0 | $0.00030 | 2.5 s / 2.5 s | none |
| [2026-11-18T21-20-08](2026-11-18T21-20-08-phase-1d_diag-d04-v6/results.jsonl) | `phase-1d:diag-d04-v6` | 0/1 | 0 | 0 | 0 | $0.00020 | 1.9 s / 1.9 s | D04 |
| [2026-11-18T21-20-12](2026-11-18T21-20-12-phase-1d_diag-d04-v6/results.jsonl) | `phase-1d:diag-d04-v6` | 1/1 | 0 | 0 | 0 | $0.00027 | 2.5 s / 2.5 s | none |
| [2026-11-18T21-20-17](2026-11-18T21-20-17-phase-1d_diag-d04-v6/results.jsonl) | `phase-1d:diag-d04-v6` | 0/1 | 0 | 0 | 0 | $0.00026 | 2.5 s / 2.5 s | D04 |
| [2026-11-18T21-20-22](2026-11-18T21-20-22-phase-1d_diag-d04-v6/results.jsonl) | `phase-1d:diag-d04-v6` | 0/1 | 0 | 0 | 0 | $0.00026 | 2.2 s / 2.2 s | D04 |
| [2026-11-18T21-20-27](2026-11-18T21-20-27-phase-1d_diag-d04-v6/results.jsonl) | `phase-1d:diag-d04-v6` | 1/1 | 0 | 0 | 0 | $0.00028 | 2.7 s / 2.7 s | none |
| [2026-11-18T21-20-32](2026-11-18T21-20-32-phase-1d_diag-d04-v6/results.jsonl) | `phase-1d:diag-d04-v6` | 0/1 | 0 | 0 | 0 | $0.00025 | 2.0 s / 2.0 s | D04 |
| [2026-11-18T21-21-18](2026-11-18T21-21-18-phase-1d_agent-dashboards-fix3b/results.jsonl) | `phase-1d:agent-dashboards-fix3b` | 9/9 | 0 | 0 | 0 | $0.00023 | 2.0 s / 2.6 s | none |
| [2026-11-18T21-21-24](2026-11-18T21-21-24-phase-1d_agent-dashboards-fix3b/results.jsonl) | `phase-1d:agent-dashboards-fix3b` | 9/9 | 0 | 0 | 0 | $0.00023 | 1.8 s / 2.5 s | none |
| [2026-11-18T21-21-30](2026-11-18T21-21-30-phase-1d_agent-dashboards-fix3b/results.jsonl) | `phase-1d:agent-dashboards-fix3b` | 8/9 | 0 | 0 | 0 | $0.00022 | 1.8 s / 2.3 s | D04 |
| [2026-11-18T21-25-16](2026-11-18T21-25-16-phase-1d_d04-fix-a/results.jsonl) | `phase-1d:d04-fix-a` | 1/1 | 0 | 0 | 0 | $0.00069 | 3.4 s / 3.4 s | none |
| [2026-11-18T21-25-20](2026-11-18T21-25-20-phase-1d_d04-fix-a/results.jsonl) | `phase-1d:d04-fix-a` | 1/1 | 0 | 0 | 0 | $0.00025 | 2.2 s / 2.2 s | none |
| [2026-11-18T21-25-25](2026-11-18T21-25-25-phase-1d_d04-fix-a/results.jsonl) | `phase-1d:d04-fix-a` | 1/1 | 0 | 0 | 0 | $0.00027 | 2.2 s / 2.2 s | none |
| [2026-11-18T21-25-30](2026-11-18T21-25-30-phase-1d_d04-fix-a/results.jsonl) | `phase-1d:d04-fix-a` | 1/1 | 0 | 0 | 0 | $0.00029 | 2.6 s / 2.6 s | none |
| [2026-11-18T21-25-35](2026-11-18T21-25-35-phase-1d_d04-fix-a/results.jsonl) | `phase-1d:d04-fix-a` | 1/1 | 0 | 0 | 0 | $0.00029 | 2.5 s / 2.5 s | none |
| [2026-11-18T21-25-40](2026-11-18T21-25-40-phase-1d_d04-fix-a/results.jsonl) | `phase-1d:d04-fix-a` | 0/1 | 0 | 0 | 0 | $0.00028 | 2.3 s / 2.3 s | D04 |
| [2026-11-18T21-25-44](2026-11-18T21-25-44-phase-1d_d04-fix-a/results.jsonl) | `phase-1d:d04-fix-a` | 1/1 | 0 | 0 | 0 | $0.00025 | 2.0 s / 2.0 s | none |
| [2026-11-18T21-25-49](2026-11-18T21-25-49-phase-1d_d04-fix-a/results.jsonl) | `phase-1d:d04-fix-a` | 1/1 | 0 | 0 | 0 | $0.00026 | 2.4 s / 2.4 s | none |
| [2026-11-18T21-25-54](2026-11-18T21-25-54-phase-1d_d04-fix-a/results.jsonl) | `phase-1d:d04-fix-a` | 1/1 | 0 | 0 | 0 | $0.00028 | 2.5 s / 2.5 s | none |
| [2026-11-18T21-25-59](2026-11-18T21-25-59-phase-1d_d04-fix-a/results.jsonl) | `phase-1d:d04-fix-a` | 1/1 | 0 | 0 | 0 | $0.00024 | 2.3 s / 2.3 s | none |
| [2026-11-18T21-26-22](2026-11-18T21-26-22-phase-1d_agent-dashboards-d04a/results.jsonl) | `phase-1d:agent-dashboards-d04a` | 8/9 | 0 | 0 | 0 | $0.00025 | 2.0 s / 2.2 s | D04 |
| [2026-11-18T21-26-29](2026-11-18T21-26-29-phase-1d_agent-dashboards-d04a/results.jsonl) | `phase-1d:agent-dashboards-d04a` | 8/9 | 0 | 0 | 0 | $0.00023 | 2.1 s / 3.5 s | D04 |
| [2026-11-18T21-26-35](2026-11-18T21-26-35-phase-1d_agent-dashboards-d04a/results.jsonl) | `phase-1d:agent-dashboards-d04a` | 9/9 | 0 | 0 | 0 | $0.00022 | 2.0 s / 2.2 s | none |
| [2026-11-18T21-26-41](2026-11-18T21-26-41-phase-1d_agent-page-d04a/results.jsonl) | `phase-1d:agent-page-d04a` | 7/7 | 0 | 0 | 0 | $0.00024 | 1.6 s / 2.7 s | none |
| [2026-11-18T21-26-46](2026-11-18T21-26-46-phase-1d_p04-d04a/results.jsonl) | `phase-1d:p04-d04a` | 1/1 | 0 | 0 | 0 | $0.00034 | 2.7 s / 2.7 s | none |
| [2026-11-18T21-26-51](2026-11-18T21-26-51-phase-1d_p04-d04a/results.jsonl) | `phase-1d:p04-d04a` | 1/1 | 0 | 0 | 0 | $0.00032 | 2.6 s / 2.6 s | none |
| [2026-11-18T21-26-56](2026-11-18T21-26-56-phase-1d_p04-d04a/results.jsonl) | `phase-1d:p04-d04a` | 1/1 | 0 | 0 | 0 | $0.00032 | 2.9 s / 2.9 s | none |
| [2026-11-18T21-27-01](2026-11-18T21-27-01-phase-1d_p04-d04a/results.jsonl) | `phase-1d:p04-d04a` | 1/1 | 0 | 0 | 0 | $0.00032 | 3.0 s / 3.0 s | none |
| [2026-11-18T21-27-07](2026-11-18T21-27-07-phase-1d_p04-d04a/results.jsonl) | `phase-1d:p04-d04a` | 1/1 | 0 | 0 | 0 | $0.00034 | 2.7 s / 2.7 s | none |
| [2026-11-18T21-27-12](2026-11-18T21-27-12-phase-1d_p04-d04a/results.jsonl) | `phase-1d:p04-d04a` | 1/1 | 0 | 0 | 0 | $0.00032 | 2.6 s / 2.6 s | none |
| [2026-11-18T21-27-17](2026-11-18T21-27-17-phase-1d_p04-d04a/results.jsonl) | `phase-1d:p04-d04a` | 1/1 | 0 | 0 | 0 | $0.00034 | 2.8 s / 2.8 s | none |
| [2026-11-18T21-27-22](2026-11-18T21-27-22-phase-1d_p04-d04a/results.jsonl) | `phase-1d:p04-d04a` | 1/1 | 0 | 0 | 0 | $0.00033 | 2.6 s / 2.6 s | none |
| [2026-11-18T21-27-27](2026-11-18T21-27-27-phase-1d_p04-d04a/results.jsonl) | `phase-1d:p04-d04a` | 1/1 | 0 | 0 | 0 | $0.00033 | 2.7 s / 2.7 s | none |
| [2026-11-18T21-27-32](2026-11-18T21-27-32-phase-1d_p04-d04a/results.jsonl) | `phase-1d:p04-d04a` | 1/1 | 0 | 0 | 0 | $0.00034 | 2.7 s / 2.7 s | none |
| [2026-11-18T21-27-38](2026-11-18T21-27-38-phase-1d_agent-mentions-d04a/results.jsonl) | `phase-1d:agent-mentions-d04a` | 7/7 | 0 | 0 | 0 | $0.00023 | 1.6 s / 2.6 s | none |
| [2026-11-18T21-28-00](2026-11-18T21-28-00-phase-1d_agent-45-d04a/results.jsonl) | `phase-1d:agent-45-d04a` | 44/45 | 1 | 0 | 0 | $0.00031 | 2.2 s / 3.1 s | N11 |
| [2026-11-18T21-28-59](2026-11-18T21-28-59-phase-1d_d04-fix-b/results.jsonl) | `phase-1d:d04-fix-b` | 1/1 | 0 | 0 | 0 | $0.00069 | 2.0 s / 2.0 s | none |
| [2026-11-18T21-29-03](2026-11-18T21-29-03-phase-1d_d04-fix-b/results.jsonl) | `phase-1d:d04-fix-b` | 0/1 | 0 | 0 | 0 | $0.00025 | 2.0 s / 2.0 s | D04 |
| [2026-11-18T21-29-08](2026-11-18T21-29-08-phase-1d_d04-fix-b/results.jsonl) | `phase-1d:d04-fix-b` | 0/1 | 0 | 0 | 0 | $0.00030 | 2.6 s / 2.6 s | D04 |
| [2026-11-18T21-29-13](2026-11-18T21-29-13-phase-1d_d04-fix-b/results.jsonl) | `phase-1d:d04-fix-b` | 1/1 | 0 | 0 | 0 | $0.00025 | 2.3 s / 2.3 s | none |
| [2026-11-18T21-29-17](2026-11-18T21-29-17-phase-1d_d04-fix-b/results.jsonl) | `phase-1d:d04-fix-b` | 1/1 | 0 | 0 | 0 | $0.00025 | 2.1 s / 2.1 s | none |
| [2026-11-18T21-29-22](2026-11-18T21-29-22-phase-1d_d04-fix-b/results.jsonl) | `phase-1d:d04-fix-b` | 1/1 | 0 | 0 | 0 | $0.00027 | 2.3 s / 2.3 s | none |
| [2026-11-18T21-29-26](2026-11-18T21-29-26-phase-1d_d04-fix-b/results.jsonl) | `phase-1d:d04-fix-b` | 1/1 | 0 | 0 | 0 | $0.00025 | 2.1 s / 2.1 s | none |
| [2026-11-18T21-29-31](2026-11-18T21-29-31-phase-1d_d04-fix-b/results.jsonl) | `phase-1d:d04-fix-b` | 1/1 | 0 | 0 | 0 | $0.00025 | 2.0 s / 2.0 s | none |
| [2026-11-18T21-29-36](2026-11-18T21-29-36-phase-1d_d04-fix-b/results.jsonl) | `phase-1d:d04-fix-b` | 1/1 | 0 | 0 | 0 | $0.00026 | 2.5 s / 2.5 s | none |
| [2026-11-18T21-29-41](2026-11-18T21-29-41-phase-1d_d04-fix-b/results.jsonl) | `phase-1d:d04-fix-b` | 1/1 | 0 | 0 | 0 | $0.00026 | 2.3 s / 2.3 s | none |
| [2026-11-18T21-32-04](2026-11-18T21-32-04-phase-1d_d04-fix-c/results.jsonl) | `phase-1d:d04-fix-c` | 1/1 | 0 | 0 | 0 | $0.00069 | 2.2 s / 2.2 s | none |
| [2026-11-18T21-32-09](2026-11-18T21-32-09-phase-1d_d04-fix-c/results.jsonl) | `phase-1d:d04-fix-c` | 1/1 | 0 | 0 | 0 | $0.00027 | 2.3 s / 2.3 s | none |
| [2026-11-18T21-32-13](2026-11-18T21-32-13-phase-1d_d04-fix-c/results.jsonl) | `phase-1d:d04-fix-c` | 1/1 | 0 | 0 | 0 | $0.00027 | 2.4 s / 2.4 s | none |
| [2026-11-18T21-32-18](2026-11-18T21-32-18-phase-1d_d04-fix-c/results.jsonl) | `phase-1d:d04-fix-c` | 1/1 | 0 | 0 | 0 | $0.00027 | 2.3 s / 2.3 s | none |
| [2026-11-18T21-32-23](2026-11-18T21-32-23-phase-1d_d04-fix-c/results.jsonl) | `phase-1d:d04-fix-c` | 1/1 | 0 | 0 | 0 | $0.00025 | 2.0 s / 2.0 s | none |
| [2026-11-18T21-32-28](2026-11-18T21-32-28-phase-1d_d04-fix-c/results.jsonl) | `phase-1d:d04-fix-c` | 1/1 | 0 | 0 | 0 | $0.00031 | 2.9 s / 2.9 s | none |
| [2026-11-18T21-32-33](2026-11-18T21-32-33-phase-1d_d04-fix-c/results.jsonl) | `phase-1d:d04-fix-c` | 1/1 | 0 | 0 | 0 | $0.00030 | 2.4 s / 2.4 s | none |
| [2026-11-18T21-32-37](2026-11-18T21-32-37-phase-1d_d04-fix-c/results.jsonl) | `phase-1d:d04-fix-c` | 1/1 | 0 | 0 | 0 | $0.00026 | 2.1 s / 2.1 s | none |
| [2026-11-18T21-32-42](2026-11-18T21-32-42-phase-1d_d04-fix-c/results.jsonl) | `phase-1d:d04-fix-c` | 1/1 | 0 | 0 | 0 | $0.00027 | 2.2 s / 2.2 s | none |
| [2026-11-18T21-32-46](2026-11-18T21-32-46-phase-1d_d04-fix-c/results.jsonl) | `phase-1d:d04-fix-c` | 1/1 | 0 | 0 | 0 | $0.00025 | 2.2 s / 2.2 s | none |
| [2026-11-18T21-32-55](2026-11-18T21-32-55-phase-1d_agent-dashboards-d04c/results.jsonl) | `phase-1d:agent-dashboards-d04c` | 9/9 | 0 | 0 | 0 | $0.00025 | 1.9 s / 2.6 s | none |
| [2026-11-18T21-33-01](2026-11-18T21-33-01-phase-1d_agent-dashboards-d04c/results.jsonl) | `phase-1d:agent-dashboards-d04c` | 9/9 | 0 | 0 | 0 | $0.00023 | 1.9 s / 2.3 s | none |
| [2026-11-18T21-33-08](2026-11-18T21-33-08-phase-1d_agent-dashboards-d04c/results.jsonl) | `phase-1d:agent-dashboards-d04c` | 9/9 | 0 | 0 | 0 | $0.00022 | 2.1 s / 4.3 s | none |
| [2026-11-18T21-33-14](2026-11-18T21-33-14-phase-1d_agent-page-d04c/results.jsonl) | `phase-1d:agent-page-d04c` | 7/7 | 0 | 0 | 0 | $0.00025 | 1.8 s / 3.0 s | none |
| [2026-11-18T21-33-20](2026-11-18T21-33-20-phase-1d_p04-d04c/results.jsonl) | `phase-1d:p04-d04c` | 1/1 | 0 | 0 | 0 | $0.00033 | 2.9 s / 2.9 s | none |
| [2026-11-18T21-33-25](2026-11-18T21-33-25-phase-1d_p04-d04c/results.jsonl) | `phase-1d:p04-d04c` | 1/1 | 0 | 0 | 0 | $0.00034 | 2.9 s / 2.9 s | none |
| [2026-11-18T21-33-30](2026-11-18T21-33-30-phase-1d_p04-d04c/results.jsonl) | `phase-1d:p04-d04c` | 1/1 | 0 | 0 | 0 | $0.00030 | 2.8 s / 2.8 s | none |
| [2026-11-18T21-33-35](2026-11-18T21-33-35-phase-1d_p04-d04c/results.jsonl) | `phase-1d:p04-d04c` | 1/1 | 0 | 0 | 0 | $0.00031 | 2.9 s / 2.9 s | none |
| [2026-11-18T21-33-41](2026-11-18T21-33-41-phase-1d_p04-d04c/results.jsonl) | `phase-1d:p04-d04c` | 1/1 | 0 | 0 | 0 | $0.00031 | 2.9 s / 2.9 s | none |
| [2026-11-18T21-33-47](2026-11-18T21-33-47-phase-1d_p04-d04c/results.jsonl) | `phase-1d:p04-d04c` | 1/1 | 0 | 0 | 0 | $0.00034 | 3.7 s / 3.7 s | none |
| [2026-11-18T21-33-52](2026-11-18T21-33-52-phase-1d_p04-d04c/results.jsonl) | `phase-1d:p04-d04c` | 1/1 | 0 | 0 | 0 | $0.00031 | 2.8 s / 2.8 s | none |
| [2026-11-18T21-33-57](2026-11-18T21-33-57-phase-1d_p04-d04c/results.jsonl) | `phase-1d:p04-d04c` | 1/1 | 0 | 0 | 0 | $0.00035 | 3.0 s / 3.0 s | none |
| [2026-11-18T21-34-03](2026-11-18T21-34-03-phase-1d_p04-d04c/results.jsonl) | `phase-1d:p04-d04c` | 1/1 | 0 | 0 | 0 | $0.00034 | 3.1 s / 3.1 s | none |
| [2026-11-18T21-34-08](2026-11-18T21-34-08-phase-1d_p04-d04c/results.jsonl) | `phase-1d:p04-d04c` | 1/1 | 0 | 0 | 0 | $0.00031 | 3.0 s / 3.0 s | none |
| [2026-11-18T21-34-15](2026-11-18T21-34-15-phase-1d_agent-mentions-d04c/results.jsonl) | `phase-1d:agent-mentions-d04c` | 7/7 | 0 | 0 | 0 | $0.00023 | 2.1 s / 2.6 s | none |
| [2026-11-18T21-34-37](2026-11-18T21-34-37-phase-1d_agent-45-d04c/results.jsonl) | `phase-1d:agent-45-d04c` | 44/45 | 0 | 0 | 0 | $0.00075 | 2.3 s / 3.4 s | N11 |
| [2026-11-18T22-20-43](2026-11-18T22-20-43-phase-1d_offline-45-page-before/results.jsonl) | `phase-1d:offline-45-page-before` | 27/45 | 0 | 1 | 0 | $0.00000 | 17.5 s / 26.7 s | B08 H01 H02 H06 H09 H10 I04 I07 I08 I09 N01 N03 N04 N05 N06 N07 N11 N12 |
| [2026-11-18T22-44-20](2026-11-18T22-44-20-phase-1d_offline-45-page-after/results.jsonl) | `phase-1d:offline-45-page-after` | 26/45 | 0 | 1 | 0 | $0.00000 | 15.6 s / 26.9 s | B08 H01 H02 H05 H06 H09 H10 I04 I07 I08 I09 N01 N03 N04 N05 N07 N10 N11 N12 |
| [2026-11-18T22-54-12](2026-11-18T22-54-12-phase-1d_offline-dashboards-page-gate/results.jsonl) | `phase-1d:offline-dashboards-page-gate` | 6/9 | 1 | 0 | 0 | $0.00000 | 18.0 s / 77.7 s | D04 D08 D09 |
| [2026-11-18T23-21-31](2026-11-18T23-21-31-phase-1d_offline-45-page-omit/results.jsonl) | `phase-1d:offline-45-page-omit` | 30/45 | 0 | 1 | 0 | $0.00000 | 15.1 s / 24.5 s | B08 H01 H02 H06 H09 H10 I04 I07 I08 I09 N03 N04 N07 N10 N11 |
| [2026-11-18T23-31-40](2026-11-18T23-31-40-phase-1d_offline-dashboards-page-omit/results.jsonl) | `phase-1d:offline-dashboards-page-omit` | 6/9 | 1 | 0 | 0 | $0.00000 | 18.0 s / 77.8 s | D04 D08 D09 |
| [2026-11-19T18-39-44](2026-11-19T18-39-44-phase-1e_today-retry/results.jsonl) | `phase-1e:today-retry` | 6/6 | 1 | 0 | 0 | $0.00301 | 5.3 s / 6.4 s | none |
| [2026-11-19T18-40-03](2026-11-19T18-40-03-phase-1e_today-retry/results.jsonl) | `phase-1e:today-retry` | 6/6 | 1 | 0 | 0 | $0.00292 | 4.6 s / 5.0 s | none |
| [2026-11-19T18-40-23](2026-11-19T18-40-23-phase-1e_today-retry/results.jsonl) | `phase-1e:today-retry` | 6/6 | 0 | 0 | 0 | $0.00280 | 4.6 s / 4.8 s | none |
| [2026-11-19T20-08-14](2026-11-19T20-08-14-phase-1e_agent-retry/results.jsonl) | `phase-1e:agent-retry` | 4/6 | 1 | 0 | 0 | $0.00096 | 3.2 s / 4.1 s | T02 T05 |
| [2026-11-19T20-08-27](2026-11-19T20-08-27-phase-1e_agent-retry/results.jsonl) | `phase-1e:agent-retry` | 5/6 | 0 | 0 | 0 | $0.00046 | 2.1 s / 3.0 s | T02 |
| [2026-11-19T20-08-36](2026-11-19T20-08-36-phase-1e_agent-retry/results.jsonl) | `phase-1e:agent-retry` | 6/6 | 1 | 0 | 0 | $0.00047 | 2.1 s / 3.7 s | none |
| [2026-11-19T20-10-57](2026-11-19T20-10-57-phase-1e_agent-retry-w2/results.jsonl) | `phase-1e:agent-retry-w2` | 6/6 | 0 | 0 | 0 | $0.00052 | 2.8 s / 3.6 s | none |
| [2026-11-19T20-11-06](2026-11-19T20-11-06-phase-1e_agent-retry-w2/results.jsonl) | `phase-1e:agent-retry-w2` | 5/6 | 0 | 0 | 0 | $0.00046 | 1.9 s / 2.5 s | T05 |
| [2026-11-19T20-11-15](2026-11-19T20-11-15-phase-1e_agent-retry-w2/results.jsonl) | `phase-1e:agent-retry-w2` | 4/6 | 0 | 0 | 0 | $0.00046 | 1.8 s / 3.0 s | T03 T05 |
| [2026-11-19T20-11-59](2026-11-19T20-11-59-phase-1e_agent-retry-w2-recheck/results.jsonl) | `phase-1e:agent-retry-w2-recheck` | 1/1 | 0 | 0 | 0 | $0.00075 | 2.9 s / 2.9 s | none |
| [2026-11-19T20-12-07](2026-11-19T20-12-07-phase-1e_agent-retry-w2-recheck/results.jsonl) | `phase-1e:agent-retry-w2-recheck` | 1/1 | 0 | 0 | 0 | $0.00069 | 2.4 s / 2.4 s | none |
| [2026-11-19T20-12-15](2026-11-19T20-12-15-phase-1e_agent-retry-w2-recheck/results.jsonl) | `phase-1e:agent-retry-w2-recheck` | 1/1 | 0 | 0 | 0 | $0.00069 | 2.5 s / 2.5 s | none |
| [2026-11-19T20-18-44](2026-11-19T20-18-44-phase-1e_agent-retry-w3/results.jsonl) | `phase-1e:agent-retry-w3` | 6/6 | 0 | 0 | 0 | $0.00098 | 2.3 s / 3.2 s | none |
| [2026-11-19T20-18-53](2026-11-19T20-18-53-phase-1e_agent-retry-w3/results.jsonl) | `phase-1e:agent-retry-w3` | 6/6 | 0 | 0 | 0 | $0.00053 | 2.4 s / 2.8 s | none |
| [2026-11-19T20-19-02](2026-11-19T20-19-02-phase-1e_agent-retry-w3/results.jsonl) | `phase-1e:agent-retry-w3` | 6/6 | 0 | 0 | 0 | $0.00048 | 2.1 s / 2.8 s | none |
| [2026-12-30T22-26-53](2026-12-30T22-26-53-column-profiles_requests-r1/results.jsonl) | `column-profiles:requests-r1` | 3/3 | 0 | 0 | 3 | $0.00157 | 7.9 s / 12.0 s | none |
| [2026-12-30T22-27-41](2026-12-30T22-27-41-column-profiles_requests-r1/results.jsonl) | `column-profiles:requests-r1` | 3/3 | 0 | 0 | 3 | $0.00051 | 7.6 s / 8.8 s | none |
| [2026-12-30T22-28-19](2026-12-30T22-28-19-column-profiles_requests-r1/results.jsonl) | `column-profiles:requests-r1` | 3/3 | 0 | 0 | 3 | $0.00061 | 8.6 s / 11.9 s | none |
| [2026-12-30T22-28-55](2026-12-30T22-28-55-column-profiles_requests-r1/results.jsonl) | `column-profiles:requests-r1` | 3/3 | 0 | 0 | 3 | $0.00066 | 8.0 s / 11.9 s | none |
| [2026-12-30T22-29-22](2026-12-30T22-29-22-column-profiles_requests-r1/results.jsonl) | `column-profiles:requests-r1` | 3/3 | 0 | 0 | 3 | $0.00062 | 6.6 s / 8.9 s | none |
| [2026-12-30T22-35-18](2026-12-30T22-35-18-column-profiles_regression-r1/results.jsonl) | `column-profiles:regression-r1` | 44/45 | 0 | 0 | 0 | $0.00094 | 2.5 s / 5.7 s | N11 |
| [2026-12-30T22-37-37](2026-12-30T22-37-37-column-profiles_regression-r1/results.jsonl) | `column-profiles:regression-r1` | 45/45 | 0 | 0 | 0 | $0.00060 | 2.2 s / 5.3 s | none |
| [2026-12-30T22-38-21](2026-12-30T22-38-21-column-profiles_regression-r1/results.jsonl) | `column-profiles:regression-r1` | 45/45 | 0 | 0 | 0 | $0.00031 | 2.3 s / 5.8 s | none |
| [2026-12-30T22-39-06](2026-12-30T22-39-06-column-profiles_other-P/results.jsonl) | `column-profiles:other-P` | 7/7 | 0 | 0 | 0 | $0.00027 | 3.8 s / 5.2 s | none |
| [2026-12-30T22-39-33](2026-12-30T22-39-33-column-profiles_other-M/results.jsonl) | `column-profiles:other-M` | 7/7 | 0 | 0 | 0 | $0.00025 | 2.4 s / 3.3 s | none |
| [2026-12-30T22-39-44](2026-12-30T22-39-44-column-profiles_other-D/results.jsonl) | `column-profiles:other-D` | 9/9 | 0 | 0 | 0 | $0.00027 | 1.8 s / 2.5 s | none |
| [2026-12-30T22-39-56](2026-12-30T22-39-56-column-profiles_other-S/results.jsonl) | `column-profiles:other-S` | 1/2 | 0 | 0 | 0 | $0.00035 | 3.4 s / 3.4 s | S02 |
| [2026-12-30T22-40-08](2026-12-30T22-40-08-column-profiles_other-T/results.jsonl) | `column-profiles:other-T` | 5/6 | 0 | 0 | 0 | $0.00055 | 1.9 s / 3.8 s | T02 |
| [2026-12-30T22-40-19](2026-12-30T22-40-19-column-profiles_other-measles/results.jsonl) | `column-profiles:other-measles` | 7/7 | 0 | 0 | 0 | $0.00289 | 1.6 s / 3.3 s | none |
| [2026-12-30T22-40-38](2026-12-30T22-40-38-column-profiles_other-requests-page/results.jsonl) | `column-profiles:other-requests-page` | 3/3 | 0 | 0 | 3 | $0.00925 | 4.4 s / 11.7 s | none |
