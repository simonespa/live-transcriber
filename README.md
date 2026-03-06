# Live Transcribe

This is a web application that transcribes live audio streams from the internet. Paste the stream URL and press the transcribe button. For URLs examples use https://streamurl.link/.

## Implementation overview

1.  **Capture the Stream:** Get the audio stream into the browser's context.
2.  **Chunk the Stream:** Use a browser API to break the continuous stream into small, manageable audio chunks (e.g., every 1-5 seconds).
3.  **Process in Parallel:** Send these chunks to a separate thread (a Web Worker) to avoid freezing the user interface (UI).
4.  **Transcribe:** Inside the Web Worker, use the Transformers.js pipeline to transcribe each audio chunk as it arrives.
5.  **Display the Output:** Send the transcribed text back to the main thread to be displayed in the UI.

This architecture ensures a responsive and non-blocking user experience, which is crucial for any web application. The solution is not only feasible but is the standard and most effective way to handle real-time speech recognition in the browser.

### Web worker vs. server-side processing comparison

| Feature | Web Worker (Client-Side) | Server-Side |
| :--- | :--- | :--- |
| **Latency** | **Very Low.** No network round-trip for processing. | **Higher.** Audio must be sent to the server and results sent back. |
| **Cost** | **Free.** Uses the client's CPU. No server infrastructure needed. | **Can be expensive.** Requires server hosting, CPU/GPU time, and bandwidth. |
| **Privacy** | **High.** Audio data never leaves the user's device. | **Lower.** Audio is sent over the network, raising privacy considerations. |
| **Performance** | **Variable.** Depends entirely on the power of the user's device (a new laptop vs. an old phone). | **Consistent & Scalable.** You control the hardware. Can use powerful GPUs for faster/more accurate models. |
| **Model Size** | **Limited.** Must use smaller, quantized models that can be downloaded and run efficiently in a browser. | **Virtually unlimited.** Can run very large, state-of-the-art models. |

**Conclusion:** For most applications, starting with a **Web Worker is the preferred modern approach**. It's cost-effective, private, and surprisingly powerful thanks to quantized models and browser performance improvements. You should only move to a server-side solution if you find that client devices are not powerful enough or if you need the accuracy of a much larger model.

## Project Structure

This example will consist of three files:

1.  `index.html`: The main page with the UI.
2.  `main.js`: The script for the main thread, handling UI and communication with the worker.
3.  `worker.js`: The Web Worker script, which will load the AI model and perform the transcription.

## Model Selection

We will use `xenova/whisper-tiny.en`. This is an excellent starting point:

  * **Quantized:** It's small (\~41 MB) and optimized for browser environments.
  * **Fast:** Provides near real-time performance on modern devices.
  * **Good Quality:** The Whisper architecture is very robust.
  * **`Xenova`:** The developer who has converted and optimized hundreds of models for Transformers.js.

## Development pre-requisite

You need a way to serve these files. You cannot just open `index.html` from your local filesystem because of security restrictions (`CORS` policy). This project uses `live-server`, but you can use any HTTP serving library.

## How It All Works Together

1.  **Initial Load (`index.html` & `main.js`)**: The page loads, `main.js` creates the Web Worker.
2.  **Model Loading (`worker.js`)**: The worker immediately starts downloading the `whisper-tiny.en` model. It sends progress updates (`model-loading`) to the main thread, which displays them. Once done, it sends `model-loaded`.
3.  **User Action (`main.js`)**: The user clicks "Start Transcription".
4.  **Stream Capture (`main.js`)**: An `<audio>` element is created, and its source is set to the stream URL. Critically, `audio.captureStream()` grabs its output as a `MediaStream`.
5.  **Chunking (`main.js`)**: A `MediaRecorder` is attached to this `MediaStream`. We call `.start(3000)`, which tells it to emit a `dataavailable` event every 3 seconds with a `Blob` of the audio recorded in that interval.
6.  **Sending to Worker (`main.js`)**: In the `ondataavailable` event, the audio `Blob` is sent to the worker using `worker.postMessage()`.
7.  **Processing in Worker (`worker.js`)**:
      * The worker receives the `Blob`.
      * The `processAudio` function uses an `OfflineAudioContext` to decode the audio and resample it to the 16kHz mono format that Whisper requires.
      * This processed `Float32Array` is fed into the `transcriber` pipeline.
      * The pipeline outputs the transcribed text.
8.  **Displaying Results (`worker.js` -\> `main.js`)**: The worker sends the text back to the main thread with a `transcription-result` message. The main thread receives this message and appends the text to the output `div`.
9.  This loop continues every 3 seconds, creating a real-time transcription effect.
