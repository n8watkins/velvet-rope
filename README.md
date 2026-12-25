# The Velvet

Brooklyn, 1983. Big Sal is on the door, the band is loud, and nobody gets in without tonight's password. You talk to him out loud. If he likes you, he lets things slip.

Everything runs on your own computer: no account, no fees, and nothing you say leaves it.

![Big Sal at the door of the Velvet](pictures/the-velvet.png)

> **Unfinished.** The bouncer, the street, the music and the password game work in tests on a cloud computer without a graphics card. It has not been run on Windows or on a real graphics card yet, so the speed there is unknown. The rest of the club comes later.

## Play it (Windows 10 or 11)

Check [what your computer needs](#your-computer-needs) first. It was made for a Radeon RX 7800 XT.

1. Unzip this folder somewhere simple, such as `C:\Velvet`.
2. Double-click **Setup**. It downloads 9.5 GB once and checks every file. If it stops, run it again and it carries on. Windows may warn you about an unknown file: choose *More info*, then *Run anyway*.
3. Double-click **Speed test**. It plays five recorded lines to Sal, times his answers and saves `speed-report.txt`.
4. Double-click **Start the Velvet**. Your browser opens at http://localhost:1983. Allow the microphone. Headphones work best.

## How to win

- You have three guesses. The third wrong one ends the night, and so does making Sal really angry.
- The lights at the top left show how much he likes you. Be funny, honest or curious about him. Don't bribe him, and don't claim to know Vinny.
- Three hints are waiting. Each needs more trust than the last, and he never gives two in a row.
- You can talk over him. He'll stop, and he'll notice.

## Settings

Make a file called `settings.json` in this folder to change things:

```json
{ "voice": "qwen", "speaker": "aiden", "depth": 0.8, "brainArgs": [] }
```

- `voice`: `qwen` (graphics card, takes direction) or `kokoro` (processor, plainer).
- `speaker`: `aiden`, `ryan`, `eric` or `uncle_fu`.
- `depth`: how deep his voice is, with `qwen`. Lower is deeper: `0.72` is a giant, `1` is the voice untouched.
- `brainArgs`: extra options for `llama-server`.

## Dependencies

### Your computer needs

These are the only things to sort out yourself. **Setup** checks for the ones marked * and tells you what is missing.

- Windows 10 (version 1803 or newer) or Windows 11, 64-bit *
- A graphics card with 16 GB of memory and a current driver, which includes Vulkan *
- The [Microsoft Visual C++ runtime](https://aka.ms/vs/17/release/vc_redist.x64.exe) *
- About 16 GB of free disk space while installing, 10 GB afterwards
- A microphone, and a current browser such as Chrome or Edge

You do not need Python, CUDA, Docker, an account or an API key.

### Setup downloads these for you

Everything lands inside this folder. The exact addresses, sizes and checksums are in [`tools/downloads.json`](tools/downloads.json). None of it is in this repository, because the files are too big for GitHub.

| What | Version | Size | Used for | Licence |
|---|---|---|---|---|
| [Node.js](https://nodejs.org) | 22.24.0 | 36 MB | Runs the game's server | MIT |
| [llama.cpp](https://github.com/ggml-org/llama.cpp) | b13710, Vulkan | 31 MB | Runs the brain | MIT |
| [audio.cpp](https://github.com/0xShug0/audio.cpp) | 0.9.9, Vulkan | 59 MB | Runs the voice | Apache 2.0 |
| [Qwen3.5 9B](https://huggingface.co/unsloth/Qwen3.5-9B-GGUF) | Q4_K_M | 5.7 GB | Sal's brain | Apache 2.0 |
| [Qwen3-TTS 1.7B CustomVoice](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice) | [q8 copy for audio.cpp](https://huggingface.co/audio-cpp/audio.cpp-gguf) | 2.8 GB | Sal's voice | Apache 2.0 |
| [Parakeet TDT 0.6B v2](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v2) | int8, English | 482 MB | Turning your speech into text | CC BY 4.0, by NVIDIA |
| [Kokoro](https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models) | multi-lang 1.0 | 350 MB | Backup voice | Apache 2.0 |
| [Silero VAD](https://github.com/snakers4/silero-vad) | ONNX | 1 MB | Hearing when you start and stop | MIT |

### npm packages

Setup installs these too, at the versions fixed in `package-lock.json`.

| Package | Version | Used for | Licence |
|---|---|---|---|
| [three](https://www.npmjs.com/package/three) | 0.188.0 | Drawing the street and the people | MIT |
| [ws](https://www.npmjs.com/package/ws) | 8.23.4 | Carrying sound between the browser and the server | MIT |
| [sherpa-onnx-node](https://www.npmjs.com/package/sherpa-onnx-node) | 2.0.4 | Running Parakeet, Silero and Kokoro | Apache 2.0 |

The fonts (Monoton, Righteous and Caveat) are included in `web/fonts` with their Open Font licences.

## What is inside

| Part | Made with | Runs on |
|---|---|---|
| Hearing you | NVIDIA Parakeet TDT 0.6B v2 and Silero VAD, through sherpa-onnx | processor |
| Sal's brain | Qwen3.5 9B, through llama.cpp | graphics card |
| Sal's voice | Qwen3-TTS 1.7B, through audio.cpp | graphics card |
| Backup voice | Kokoro, through sherpa-onnx | processor |
| The street, the people, the song | Three.js and the browser's own sound, all made for this game | graphics card |

The brain never knows the password. The rules in `server/game.js` do: they check guesses, count trust and hand Sal one hint at a time, and every line he says is checked before he says it.

For developers: `npm test` runs the checks, `npm start` opens the club, `npm run speed` runs the speed test.
