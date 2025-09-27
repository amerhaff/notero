let currentTranscript = '';
let transcriptData = null;
let isRecording = false;
const textProcessor = new TextProcessor();

// Browser compatibility
const browser = (function() {
  if (typeof chrome !== 'undefined' && chrome.runtime) {
    return chrome;
  } else if (typeof browser !== 'undefined' && browser.runtime) {
    return browser;
  } else {
    throw new Error('Extension API not available');
  }
})();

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
  browser.storage.local.get(['transcript']).then(function(result) {
    if (result.transcript) {
      currentTranscript = result.transcript;
      updateTranscriptDisplay();
      showTranscriptControls();
    }
  }).catch(function(error) {
    console.error('Error retrieving stored transcript:', error);
  });

  async function startTranscription() {
    try {
      const [tab] = await browser.tabs.query({ active: true, currentWindow: true });

      // Inject content script
      await browser.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js']
      });

      // Send message to start transcription
      browser.tabs.sendMessage(tab.id, { action: 'startTranscription' }).then(function(response) {
        if (response && response.success) {
          isRecording = true;
          updateStatus('recording', 'Recording audio...');
          startBtn.style.display = 'none';
          stopBtn.style.display = 'block';

          // Start polling for transcript updates
          pollForUpdates(tab.id);
        } else {
          const errorMsg = response && response.error ? response.error : 'No video found on page';
          updateStatus('idle', `Error: ${errorMsg}`);
        }
      }).catch(function(error) {
        console.error('Error starting transcription:', error);
        updateStatus('idle', `Error: ${error.message || 'Failed to start transcription'}`);
      });
    } catch (error) {
      console.error('Error starting transcription:', error);
      updateStatus('idle', 'Error starting transcription');
    }
  }

  async function stopTranscription() {
    try {
      const [tab] = await browser.tabs.query({ active: true, currentWindow: true });

      browser.tabs.sendMessage(tab.id, { action: 'stopTranscription' }).then(function(response) {
        isRecording = false;
        updateStatus('ready', 'Transcription complete');
        startBtn.style.display = 'block';
        stopBtn.style.display = 'none';

        if (currentTranscript) {
          showTranscriptControls();
        }
      }).catch(function(error) {
        console.error('Error stopping transcription:', error);
        isRecording = false;
        updateStatus('idle', 'Error stopping transcription');
      });
    } catch (error) {
      console.error('Error stopping transcription:', error);
    }
  }

  function pollForUpdates(tabId) {
    if (!isRecording) return;
    
    browser.tabs.sendMessage(tabId, { action: 'getTranscript' }).then(function(response) {
      if (response && response.transcript) {
        currentTranscript = response.transcript;
        transcriptData = {
          text: response.transcript,
          segments: response.segments || [],
          duration: response.duration || '00:00'
        };
        updateTranscriptDisplay();
        
        // Save to storage
        browser.storage.local.set({
          transcript: currentTranscript,
          transcriptData: transcriptData
        });
      }
      
      // Continue polling if still recording
      if (isRecording) {
        setTimeout(() => pollForUpdates(tabId), 1000);
      }
    }).catch(function(error) {
      console.error('Error polling for updates:', error);
      // Continue polling even if there's an error, in case it's temporary
      if (isRecording) {
        setTimeout(() => pollForUpdates(tabId), 2000); // Wait a bit longer on error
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
      const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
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
    browser.storage.local.remove(['transcript']);
  }
});