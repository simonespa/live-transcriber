// Get references to the UI elements
const statusDisplay = document.getElementById("status");
const startButton = document.getElementById("start-button");
const audioUrlInput = document.getElementById("audio-url");
const outputText = document.getElementById("output");
const audioPlayer = document.getElementById("audio-player");

// Create a new Web Worker
const worker = new Worker("worker.js");

// --- State Management ---
let mediaRecorder;
let isRecording = false;

// --- Event Listeners ---

// Start button click handler
startButton.addEventListener("click", () => {
  if (!isRecording) {
    startTranscription();
  } else {
    stopTranscription();
  }
});

// Listen for messages from the worker
worker.onmessage = (event) => {
  const message = event.data;
  switch (message.type) {
    case "model-loading":
      statusDisplay.textContent = `Status: ${
        message.data.status
      }... (${Math.round(message.data.progress)}%)`;
      break;
    case "model-loaded":
      statusDisplay.textContent = "Status: Model loaded. Ready to transcribe.";
      startButton.disabled = false;
      break;
    case "transcription-result":
      // Append the new text to the output
      outputText.textContent += message.data.text;
      break;
    case "error":
      statusDisplay.textContent = `Status: Error - ${message.data}`;
      console.error("Worker error:", message.data);
      stopTranscription(); // Stop on error
      break;
  }
};

// --- Core Functions ---

function startTranscription() {
  const audioUrl = audioUrlInput.value;
  if (!audioUrl) {
    alert("Please provide a valid audio stream URL.");
    return;
  }

  try {
    // Set up the audio player
    audioPlayer.src = audioUrl;
    audioPlayer.play().catch((e) => {
      console.error("Error playing audio:", e);
      statusDisplay.textContent =
        "Status: Error playing audio. Check URL and browser permissions.";
      alert(
        "Could not play the audio stream. This might be due to a CORS issue or an invalid URL. Many radio streams block direct browser access."
      );
      return;
    });

    // The `captureStream()` method is the key here.
    // It returns a MediaStream which can be used by MediaRecorder.
    // Note: This requires the audio element to have `crossOrigin="anonymous"`.
    const stream = audioPlayer.captureStream();

    // Set up the MediaRecorder to chunk the stream
    // The `timeslice` parameter (in ms) tells it how often to create a chunk.
    // A value of 2000-5000ms (2-5 seconds) is a good starting point.
    mediaRecorder = new MediaRecorder(stream);
    const CHUNK_TIMESLICE_MS = 3000;

    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        // The chunk is a Blob. Send it to the worker.
        // The second argument `[event.data]` is a list of transferable objects.
        // This can improve performance by transferring ownership of the data
        // rather than copying it, but a Blob isn't transferable.
        // We'll just send a copy.
        worker.postMessage({ type: "audio-chunk", data: event.data });
      }
    };

    mediaRecorder.onstart = () => {
      statusDisplay.textContent = "Status: Transcription started...";
      startButton.textContent = "Stop Transcription";
      isRecording = true;
    };

    mediaRecorder.onstop = () => {
      statusDisplay.textContent = "Status: Stopped.";
      startButton.textContent = "Start Transcription";
      isRecording = false;
    };

    // Start recording and creating chunks
    mediaRecorder.start(CHUNK_TIMESLICE_MS);
  } catch (error) {
    console.error("Error starting transcription:", error);
    statusDisplay.textContent = `Status: Error - ${error.message}`;
  }
}

function stopTranscription() {
  if (mediaRecorder && mediaRecorder.state === "recording") {
    mediaRecorder.stop();
  }
  audioPlayer.pause();
  audioPlayer.src = ""; // Detach the stream
  outputText.textContent = ""; // Clear output
}

// Initial setup
statusDisplay.textContent = "Status: Waiting for model to load...";
startButton.disabled = true;

console.log("Script Loaded");
