// Import the Transformers.js library
import {
  pipeline,
  env,
} from "https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.1";

// --- Worker Setup ---

// Since we are running in a worker, we need to disable some checks.
env.allowLocalModels = false; // We are loading from Hugging Face Hub
env.useBrowserCache = true; // Cache models in the browser for faster subsequent loads

// Define a class to encapsulate the transcription pipeline
class TranscriptionPipeline {
  static task = "automatic-speech-recognition";
  static model = "xenova/whisper-tiny.en";
  static instance = null;

  static async getInstance(progress_callback = null) {
    if (this.instance === null) {
      this.instance = await pipeline(this.task, this.model, {
        progress_callback,
      });
    }
    return this.instance;
  }
}

// Listen for messages from the main thread
self.onmessage = async (event) => {
  const message = event.data;
  if (message.type === "audio-chunk") {
    try {
      // Get the transcriber instance
      const transcriber = await TranscriptionPipeline.getInstance();

      // The data is a Blob. We need to convert it to a Float32Array
      // that the model can understand.
      const audioData = await processAudio(message.data);

      // Perform the transcription
      const output = await transcriber(audioData, {
        // Parameters to control the transcription process
        chunk_length_s: 30, // Process in 30-second chunks
        stride_length_s: 5, // Overlap chunks by 5 seconds
        language: "english",
        task: "transcribe",
      });

      // Send the result back to the main thread
      self.postMessage({ type: "transcription-result", data: output });
    } catch (error) {
      console.error("Error during transcription in worker:", error);
      self.postMessage({ type: "error", data: error.message });
    }
  }
};

/**
 * Helper function to process the audio Blob from MediaRecorder.
 * It decodes the audio and resamples it to the required 16kHz mono Float32Array.
 * @param {Blob} audioBlob The audio chunk from MediaRecorder.
 * @returns {Promise<Float32Array>} The processed audio data.
 */
async function processAudio(audioBlob) {
  // 1. Get the ArrayBuffer from the Blob
  const arrayBuffer = await audioBlob.arrayBuffer();

  // 2. Decode the audio data
  // We need an AudioContext to decode the data.
  // `OfflineAudioContext` is faster as it doesn't involve hardware.
  const audioContext = new OfflineAudioContext({
    numberOfChannels: 1,
    sampleRate: 16000, // Whisper models expect 16kHz
    length: 1, // A dummy length, it will be overridden by the decoded data
  });

  const decoded = await audioContext.decodeAudioData(arrayBuffer);

  // 3. Resample if necessary
  // Whisper models require a 16kHz sample rate. The browser might record at a different rate.
  // The `decodeAudioData` process in an `OfflineAudioContext` initialized to 16kHz
  // handles the resampling for us.

  // 4. Get the Float32Array data from the first channel
  return decoded.getChannelData(0);
}

// --- Model Loading ---

// Immediately attempt to load the model and report progress.
(async () => {
  try {
    console.log("Loading transcription model...");
    await TranscriptionPipeline.getInstance((data) => {
      // This callback is executed during model loading
      self.postMessage({ type: "model-loading", data: data });
    });
    // Send a message to the main thread that the model is ready
    self.postMessage({ type: "model-loaded" });
  } catch (error) {
    console.error("Error loading model in worker:", error);
    self.postMessage({
      type: "error",
      data: `Failed to load model: ${error.message}`,
    });
  }
})();
