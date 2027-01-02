# Decisions walkthrough

Makes `docs/assets/video/decisions.mp4` (with `.webm`, `.vtt` captions and `-poster.png`), shown on the docs home page and in [Models](../../../../docs/conventions/models.md#decisions).
It runs offline: the chat model is scripted (`../../fakellm.bxs` with `model.json`), and the decision model is the `mock` provider, told what to answer by `project/middleware/DemoDecisions.bx`.
The voice, music and mix are those of the [web UI trailer](../trailer/README.md), which also says how to get the voice model.

| File | What it does |
| --- | --- |
| `project/` | The demo agent: two profiles, a `billing` sub-agent, the router, the guard, a refund tool, and a web UI account `ada` (password `demo-password`) |
| `model.json` | The scripted chat answers |
| `scenes.json` | One entry per scene: narration and caption |
| `capture.js` | Records the scenes with Playwright; writes `out/picture.mp4` and `out/timeline.json` |
| `terminal.sh` | Writes the real output of the terminal scene's commands |

## Steps

Unset any provider keys first, so the recording shows none.

1. Copy `project/` to a work folder, then `bxAgents build` and `bxAgents serve --port=8791` it with a fresh `BXAGENTS_HOME` and `DEMO_ADMIN_TOKEN=adminsecret`, and start the scripted model: `boxlang ../../fakellm.bxs --port=8080 --script=$PWD/model.json`
2. `python -I ../trailer/narrate.py --out=out --folder=<voice model folder> --scenes=$PWD/scenes.json`
3. `./terminal.sh > out/terminal.txt` (run it in the built project folder with the same `BXAGENTS_HOME`)
4. `NODE_PATH=$(npm root -g) node capture.js --url=http://127.0.0.1:8791 --out=out`
5. `boxlang <bx-audio>/examples/01-pop-drive/pop-drive.bxs --out=out/music.wav --bars=54`
6. `boxlang ../trailer/mix.bxs --out=out --music=out/music.wav --video=out/picture.mp4 --videoOut=out/mixed.mp4 --name=decisions`
7. `ffmpeg -i out/mixed.mp4 -c:v copy -c:a aac -b:a 96k -movflags +faststart out/decisions.mp4`, then `ffmpeg -i out/decisions.mp4 -c:v libvpx-vp9 -crf 36 -b:v 0 -c:a libopus -b:a 64k out/decisions.webm`. The poster is `out/shots/poster-intro.png`.

Record on a fresh data home each time, or the old chats and audit rows show up.
