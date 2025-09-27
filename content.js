let mediaRecorder;
let audioChunks = [];
let transcript = '';
let recognition;
let isTranscribing = false;
let transcriptSegments = [];
let startTime = null;

// Initialize speech recognition
if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  recognition = new SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = 'en-US';
  
  recognition.onresult = function(event) {
    let finalTranscript = '';
    let interimTranscript = '';
    
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const transcriptPart = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        finalTranscript += transcriptPart + ' ';
      } else {
        interimTranscript += transcriptPart;
      }
    }
    
    if (finalTranscript) {
      transcript += finalTranscript;
      
      // Add timestamp segment
      const currentTime = startTime ? Date.now() - startTime : 0;
      const timestamp = formatTimestamp(currentTime);
      
      transcriptSegments.push({
        text: finalTranscript.trim(),
        timestamp: timestamp,
        time: currentTime
      });
    }
  };
  
  recognition.onerror = function(event) {
    console.error('Speech recognition error:', event.error);
  };
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'startTranscription') {
    startTranscription().then(success => {
      sendResponse({ success });
    }).catch(error => {
      console.error('Error starting transcription:', error);
      sendResponse({ success: false, error: error.message });
    });
    return true; // Keep message channel open for async response
  }
  
  if (request.action === 'stopTranscription') {
    stopTranscription();
    sendResponse({ success: true });
  }
  
  if (request.action === 'getTranscript') {
    sendResponse({ 
      transcript,
      segments: transcriptSegments,
      duration: startTime ? formatTimestamp(Date.now() - startTime) : '00:00'
    });
  }
});

async function startTranscription() {
  try {
    // Find video element
    const video = findVideoElement();
    if (!video) {
      throw new Error('No video element found on this page');
    }
    
    // Get audio stream from the page
    const stream = await getAudioStream();
    
    // Start speech recognition
    if (recognition) {
      transcript = '';
      transcriptSegments = [];
      startTime = Date.now();
      recognition.start();
      isTranscribing = true;
    }
    
    return true;
  } catch (error) {
    console.error('Failed to start transcription:', error);
    throw error;
  }
}

function stopTranscription() {
  if (recognition && isTranscribing) {
    recognition.stop();
    isTranscribing = false;
  }
  
  if (mediaRecorder && mediaRecorder.state === 'recording') {
    mediaRecorder.stop();
  }
}

function findVideoElement() {
  // Look for HTML5 video elements
  const videos = document.querySelectorAll('video');
  
  // Return the first playing video, or the first video if none are playing
  for (const video of videos) {
    if (!video.paused && !video.ended) {
      return video;
    }
  }
  
  // Check for YouTube video
  if (window.location.hostname.includes('youtube.com')) {
    return document.querySelector('video') || document.querySelector('.video-stream');
  }
  
  // Check for other video platforms
  const videoSelectors = [
    'video',
    '[data-testid="player-video"]', // Twitter
    '.vp-video', // Vimeo
    '.video-player video', // Generic
    '.player video' // Generic
  ];
  
  for (const selector of videoSelectors) {
    const element = document.querySelector(selector);
    if (element) return element;
  }
  
  return videos[0] || null;
}

async function getAudioStream() {
  try {
    // Try to capture tab audio (requires special permissions in manifest v3)
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: false,
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false
      }
    });
    
    return stream;
  } catch (error) {
    // Fallback: try to get microphone audio
    console.log('Could not capture tab audio, falling back to microphone');
    try {
      const micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      return micStream;
    } catch (micError) {
      console.error('Could not access microphone:', micError);
      throw new Error('Could not access audio. Please enable microphone permissions.');
    }
  }
}

// Alternative approach using Web Audio API for better audio capture
function setupAudioContext(video) {
  try {
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const source = audioContext.createMediaElementSource(video);
    const destination = audioContext.createMediaStreamDestination();
    
    source.connect(destination);
    source.connect(audioContext.destination); // Continue playing audio
    
    return destination.stream;
  } catch (error) {
    console.error('Could not setup audio context:', error);
    return null;
  }
}

// Inject a script to access video audio directly
function injectAudioCapture() {
  const script = document.createElement('script');
  script.textContent = `
    window.noteroAudioCapture = {
      captureVideoAudio: function(videoElement) {
        try {
          const audioContext = new (window.AudioContext || window.webkitAudioContext)();
          const source = audioContext.createMediaElementSource(videoElement);
          const destination = audioContext.createMediaStreamDestination();
          
          source.connect(destination);
          source.connect(audioContext.destination);
          
          return destination.stream;
        } catch (error) {
          console.error('Audio capture failed:', error);
          return null;
        }
      }
    };
  `;
  
  document.head.appendChild(script);
  setTimeout(() => document.head.removeChild(script), 100);
}

// Utility function to format timestamps
function formatTimestamp(milliseconds) {
  const totalSeconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}