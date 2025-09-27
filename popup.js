let currentTranscript = '';
let transcriptData = null;
let isRecording = false;
const textProcessor = new TextProcessor();

document.addEventListener('DOMContentLoaded', function() {
  const startBtn = document.getElementById('startBtn');
  const stopBtn = document.getElementById('stopBtn');
  const downloadBtn = document.getElementById('downloadBtn');
  const clearBtn = document.getElementById('clearBtn');
  const status = document.getElementById('status');
  const transcriptDiv = document.getElementById('transcript');

  startBtn.addEventListener('click', startTranscription);
  stopBtn.addEventListener('click', stopTranscription);
  downloadBtn.addEventListener('click', downloadPDF);
  clearBtn.addEventListener('click', clearTranscript);

  // Check if there's existing transcript
  chrome.storage.local.get(['transcript'], function(result) {
    if (result.transcript) {
      currentTranscript = result.transcript;
      updateTranscriptDisplay();
      showTranscriptControls();
    }
  });

  async function startTranscription() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      // Inject content script
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js']
      });

      // Send message to start transcription
      chrome.tabs.sendMessage(tab.id, { action: 'startTranscription' }, function(response) {
        if (response && response.success) {
          isRecording = true;
          updateStatus('recording', 'Recording audio...');
          startBtn.style.display = 'none';
          stopBtn.style.display = 'block';
          
          // Start polling for transcript updates
          pollForUpdates(tab.id);
        } else {
          updateStatus('idle', 'Error: No video found on page');
        }
      });
    } catch (error) {
      console.error('Error starting transcription:', error);
      updateStatus('idle', 'Error starting transcription');
    }
  }

  async function stopTranscription() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      chrome.tabs.sendMessage(tab.id, { action: 'stopTranscription' }, function(response) {
        isRecording = false;
        updateStatus('ready', 'Transcription complete');
        startBtn.style.display = 'block';
        stopBtn.style.display = 'none';
        
        if (currentTranscript) {
          showTranscriptControls();
        }
      });
    } catch (error) {
      console.error('Error stopping transcription:', error);
    }
  }

  function pollForUpdates(tabId) {
    if (!isRecording) return;
    
    chrome.tabs.sendMessage(tabId, { action: 'getTranscript' }, function(response) {
      if (response && response.transcript) {
        currentTranscript = response.transcript;
        transcriptData = {
          text: response.transcript,
          segments: response.segments || [],
          duration: response.duration || '00:00'
        };
        updateTranscriptDisplay();
        
        // Save to storage
        chrome.storage.local.set({ 
          transcript: currentTranscript,
          transcriptData: transcriptData 
        });
      }
      
      // Continue polling if still recording
      if (isRecording) {
        setTimeout(() => pollForUpdates(tabId), 1000);
      }
    });
  }

  function updateStatus(type, message) {
    status.className = `status ${type}`;
    status.textContent = message;
  }

  function updateTranscriptDisplay() {
    if (currentTranscript) {
      transcriptDiv.style.display = 'block';
      transcriptDiv.textContent = currentTranscript;
      transcriptDiv.scrollTop = transcriptDiv.scrollHeight;
    }
  }

  function showTranscriptControls() {
    downloadBtn.style.display = 'block';
    clearBtn.style.display = 'block';
  }

  async function downloadPDF() {
    if (!currentTranscript || !transcriptData) return;
    
    updateStatus('transcribing', 'Generating structured PDF...');
    
    try {
      // Get current tab info for title
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const pageTitle = tab.title || 'Video Transcript';
      
      // Process and structure the transcript
      const structuredData = textProcessor.structureTranscript(transcriptData);
      const sections = textProcessor.formatForPDF(structuredData, pageTitle);
      
      // Generate PDF using jsPDF
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF();
      let yPosition = 20;
      
      sections.forEach(section => {
        // Check if we need a new page
        if (yPosition > 250) {
          doc.addPage();
          yPosition = 20;
        }
        
        if (section.type === 'header') {
          doc.setFontSize(section.fontSize || 18);
          doc.setFont(undefined, 'bold');
          doc.text(section.content, 20, yPosition);
          yPosition += 15;
          
        } else if (section.type === 'metadata') {
          doc.setFontSize(10);
          doc.setFont(undefined, 'normal');
          section.content.forEach(line => {
            doc.text(line, 20, yPosition);
            yPosition += 6;
          });
          yPosition += 5;
          
        } else if (section.type === 'section') {
          // Section title
          doc.setFontSize(14);
          doc.setFont(undefined, 'bold');
          doc.text(section.title, 20, yPosition);
          yPosition += 10;
          
          // Section content
          doc.setFontSize(11);
          doc.setFont(undefined, 'normal');
          
          if (section.isList) {
            section.content.forEach(item => {
              if (yPosition > 250) {
                doc.addPage();
                yPosition = 20;
              }
              doc.text(`• ${item}`, 25, yPosition);
              yPosition += 7;
            });
          } else if (section.isTranscript) {
            section.content.forEach(segment => {
              if (yPosition > 250) {
                doc.addPage();
                yPosition = 20;
              }
              doc.setFont(undefined, 'bold');
              doc.text(`[${segment.timestamp}]`, 20, yPosition);
              doc.setFont(undefined, 'normal');
              
              const lines = doc.splitTextToSize(segment.text, 150);
              lines.forEach(line => {
                if (yPosition > 250) {
                  doc.addPage();
                  yPosition = 20;
                }
                doc.text(line, 40, yPosition);
                yPosition += 6;
              });
              yPosition += 3;
            });
          } else {
            const lines = doc.splitTextToSize(section.content, 170);
            lines.forEach(line => {
              if (yPosition > 250) {
                doc.addPage();
                yPosition = 20;
              }
              doc.text(line, 20, yPosition);
              yPosition += 6;
            });
          }
          
          yPosition += 10;
        }
      });
      
      // Download the PDF
      doc.save(`notero-structured-notes-${Date.now()}.pdf`);
      
      updateStatus('ready', 'Structured PDF downloaded successfully!');
    } catch (error) {
      console.error('Error generating PDF:', error);
      updateStatus('ready', 'Error generating PDF');
    }
  }

  function clearTranscript() {
    currentTranscript = '';
    transcriptDiv.style.display = 'none';
    downloadBtn.style.display = 'none';
    clearBtn.style.display = 'none';
    updateStatus('idle', 'Ready to transcribe');
    
    // Clear from storage
    chrome.storage.local.remove(['transcript']);
  }
});