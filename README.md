# Notero - AI-Powered Video Transcription & Note-Taking

A powerful Chrome/Firefox browser extension that transcribes video content and generates structured, summarized PDF notes - similar to Otter.ai but for any video on the web.

## ✨ Features

- **🎥 Universal Video Support**: Works on YouTube, Vimeo, and any video platform
- **🎤 Real-time Transcription**: Live audio-to-text using Web Speech API
- **📊 Intelligent Summarization**: Automatic extraction of key points and topics
- **⏱️ Timestamped Notes**: Organized transcript with precise timestamps
- **📄 Structured PDF Export**: Professional notes with sections for:
  - Executive Summary
  - Key Topics & Phrases
  - Action Items
  - Full Timestamped Transcript
- **🧠 Smart Text Processing**: Automatic identification of important themes and action items

## Installation

### For Development

1. Clone or download this repository
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable "Developer mode" in the top right
4. Click "Load unpacked" and select the `notero` folder
5. The extension icon should appear in your browser toolbar

### For Firefox

1. Navigate to `about:debugging`
2. Click "This Firefox"
3. Click "Load Temporary Add-on"
4. Select the `manifest.json` file from the `notero` folder

## Usage

1. Navigate to any page with a video (YouTube, Vimeo, etc.)
2. Click the Notero extension icon in your browser toolbar
3. Click "Start Transcription" to begin recording
4. The extension will transcribe audio in real-time
5. Click "Stop Transcription" when finished
6. Click "Download PDF Notes" to save your transcript

## Permissions

- **Active Tab**: Access the current tab to detect videos
- **Scripting**: Inject content scripts for video detection
- **Downloads**: Save PDF files to your computer

## 🔧 Technical Details

### Core Technologies
- **Web Speech API**: Real-time speech recognition
- **Content Scripts**: Video detection across platforms
- **Text Processing**: Custom NLP for summarization and key point extraction
- **PDF Generation**: Structured document creation with multiple sections
- **Chrome Extension APIs**: Seamless browser integration

### Smart Features
- **Automatic Summarization**: Extractive summarization using frequency analysis
- **Key Phrase Extraction**: Identifies important topics and themes
- **Action Item Detection**: Finds tasks and follow-up items
- **Timestamp Integration**: Links transcript segments to video timeline

## ⚠️ Current Limitations

- Requires microphone permissions for audio capture
- English language support (multilingual coming soon)
- Audio quality affects transcription accuracy
- Some platforms may restrict audio access

## 🚀 Roadmap

- [ ] Multi-language support
- [ ] Speaker identification
- [ ] Integration with popular note-taking apps
- [ ] Offline transcription capabilities
- [ ] Custom vocabulary and terminology
- [ ] Export to multiple formats (Markdown, Word, etc.)
- [ ] Cloud sync and storage options

## Troubleshooting

**No audio detected**: Ensure microphone permissions are granted and audio is playing.

**Poor transcription quality**: Check audio levels and reduce background noise.

**Extension not working**: Refresh the page and try again, or reload the extension.

## Development

The extension consists of:
- `manifest.json`: Extension configuration
- `popup.html/js`: User interface
- `content.js`: Video detection and transcription
- `jspdf.min.js`: PDF generation library

## License

MIT License - feel free to modify and distribute.