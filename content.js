let mediaRecorder;
let audioChunks = [];
let transcript = '';
let recognition;
let isTranscribing = false;
let transcriptSegments = [];
let startTime = null;

// Initialize speech recognition
console.log('Notero: Content script loaded');
console.log('Notero: Checking speech recognition support...');

// Check browser compatibility
function getBrowserInfo() {
  const userAgent = navigator.userAgent;
  if (userAgent.includes('Chrome') && !userAgent.includes('Edge')) {
    return 'Chrome';
  } else if (userAgent.includes('Firefox')) {
    return 'Firefox';
  } else if (userAgent.includes('Safari') && !userAgent.includes('Chrome')) {
    return 'Safari';
  } else if (userAgent.includes('Edge')) {
    return 'Edge';
  }
  return 'Unknown';
}

const browserName = getBrowserInfo();
console.log(`Notero: Running on ${browserName}`);

// Speech recognition compatibility check
let speechRecognitionAvailable = false;
if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
  console.log('Notero: Speech recognition API detected');

  // Firefox doesn't support Speech Recognition API
  if (browserName === 'Firefox') {
    console.warn('Notero: Firefox does not support Web Speech API. Microphone transcription will not work.');
    speechRecognitionAvailable = false;
  } else {
    speechRecognitionAvailable = true;
    console.log('Notero: Speech recognition supported');

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    try {
      recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';
      console.log('Notero: Speech recognition initialized');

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
        console.error('Notero: Speech recognition error:', event.error);
        if (event.error === 'not-allowed') {
          console.error('Notero: Microphone permission denied');
        } else if (event.error === 'no-speech') {
          console.warn('Notero: No speech detected');
        }
      };

      recognition.onend = function() {
        console.log('Notero: Speech recognition ended');
        isTranscribing = false;
      };
    } catch (error) {
      console.error('Notero: Failed to initialize speech recognition:', error);
      speechRecognitionAvailable = false;
    }
  }
} else {
  console.error('Notero: Speech recognition not supported in this browser');
  speechRecognitionAvailable = false;
}

// Browser compatibility
const browser = (function() {
  if (typeof chrome !== 'undefined' && chrome.runtime) {
    return chrome;
  } else if (typeof browser !== 'undefined' && browser.runtime) {
    return browser;
  } else {
    // Fallback for browsers without extension API
    return {
      runtime: {
        onMessage: {
          addListener: () => {}
        }
      },
      storage: {
        local: {
          get: () => Promise.resolve({}),
          set: () => Promise.resolve()
        }
      }
    };
  }
})();

// Listen for messages from popup
browser.runtime.onMessage.addListener((request, sender, sendResponse) => {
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
    console.log('Notero: Starting transcription...');

    // Check browser compatibility first
    if (!speechRecognitionAvailable) {
      const errorMsg = browserName === 'Firefox'
        ? 'Speech recognition is not supported in Firefox. Please use Chrome, Edge, or Safari.'
        : 'Speech recognition not supported in this browser';
      console.error('Notero:', errorMsg);
      throw new Error(errorMsg);
    }

    // Find video element
    const video = findVideoElement();
    console.log('Notero: Video element:', video);

    if (!video) {
      console.error('Notero: No video element found');
      throw new Error('No video element found on this page. Make sure you\'re on a page with a video player.');
    }

    console.log('Notero: Video found, starting speech recognition...');

    // Start speech recognition (microphone-based transcription)
    if (recognition && speechRecognitionAvailable) {
      console.log('Notero: Speech recognition available, starting...');
      transcript = '';
      transcriptSegments = [];
      startTime = Date.now();

      // Reset any previous state
      if (isTranscribing) {
        recognition.stop();
        await new Promise(resolve => setTimeout(resolve, 100));
      }

      recognition.start();
      isTranscribing = true;
      console.log('Notero: Speech recognition started successfully');
    } else {
      console.error('Notero: Speech recognition not available');
      throw new Error('Speech recognition not supported in this browser');
    }

    return true;
  } catch (error) {
    console.error('Notero: Failed to start transcription:', error);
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
  console.log('Notero: Searching for video elements...');

  // Look for HTML5 video elements
  const videos = document.querySelectorAll('video');
  console.log(`Notero: Found ${videos.length} video elements`);

  // Return the first playing video, or the first video if none are playing
  for (const video of videos) {
    console.log(`Notero: Video found - paused: ${video.paused}, ended: ${video.ended}, currentTime: ${video.currentTime}`);
    if (!video.paused && !video.ended && video.currentTime >= 0) {
      console.log('Notero: Using actively playing video');
      return video;
    }
  }

  // Check for YouTube video specifically
  if (window.location.hostname.includes('youtube.com')) {
    console.log('Notero: Checking YouTube selectors...');
    const ytSelectors = [
      'video.html5-main-video',
      'video.video-stream',
      '.html5-video-player video',
      '#movie_player video',
      'video'
    ];

    for (const selector of ytSelectors) {
      const ytVideo = document.querySelector(selector);
      if (ytVideo && ytVideo.tagName === 'VIDEO') {
        console.log(`Notero: Found YouTube video with selector: ${selector}`);
        return ytVideo;
      }
    }
  }

  // Check for Vimeo
  if (window.location.hostname.includes('vimeo.com')) {
    console.log('Notero: Checking Vimeo selectors...');
    const vimeoSelectors = [
      'video',
      '.vp-video',
      '.player video'
    ];

    for (const selector of vimeoSelectors) {
      const vimeoVideo = document.querySelector(selector);
      if (vimeoVideo && vimeoVideo.tagName === 'VIDEO') {
        console.log(`Notero: Found Vimeo video with selector: ${selector}`);
        return vimeoVideo;
      }
    }
  }

  // Check for other video platforms
  const videoSelectors = [
    'video',
    '[data-testid="player-video"]', // Twitter
    '.video-player video', // Generic
    '.player video', // Generic
    '.video-container video', // Generic
    'main video', // Generic
    'article video' // Generic
  ];

  for (const selector of videoSelectors) {
    const element = document.querySelector(selector);
    if (element && element.tagName === 'VIDEO') {
      console.log(`Notero: Found video with selector: ${selector}`);
      return element;
    }
  }

  // Return the first video found, even if not playing
  if (videos.length > 0) {
    console.log('Notero: Using first available video');
    return videos[0];
  }

  console.log('Notero: No video elements found - this might be an iframe or unsupported platform');

  // Check for iframes that might contain videos
  const iframes = document.querySelectorAll('iframe');
  if (iframes.length > 0) {
    console.log(`Notero: Found ${iframes.length} iframe elements - video might be in embedded content`);
    // For now, we'll return null but inform the user
    console.log('Notero: Consider using the extension directly on the video hosting site (YouTube, Vimeo, etc.)');
  }

  return null;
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