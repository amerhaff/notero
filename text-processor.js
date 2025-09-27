// Text processing and summarization utilities
class TextProcessor {
  constructor() {
    this.stopWords = new Set([
      'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 
      'with', 'by', 'from', 'up', 'about', 'into', 'through', 'during', 'before', 
      'after', 'above', 'below', 'between', 'among', 'is', 'are', 'was', 'were', 
      'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 
      'would', 'could', 'should', 'may', 'might', 'must', 'shall', 'can', 'this', 
      'that', 'these', 'those', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 
      'me', 'him', 'her', 'us', 'them', 'my', 'your', 'his', 'her', 'its', 
      'our', 'their', 'what', 'which', 'who', 'when', 'where', 'why', 'how'
    ]);
  }

  // Split transcript into sentences
  splitIntoSentences(text) {
    return text.match(/[^\.!?]+[\.!?]+/g) || [text];
  }

  // Extract key phrases using simple frequency analysis
  extractKeyPhrases(text, maxPhrases = 10) {
    const words = text.toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(word => word.length > 3 && !this.stopWords.has(word));

    const wordFreq = {};
    words.forEach(word => {
      wordFreq[word] = (wordFreq[word] || 0) + 1;
    });

    // Extract 2-3 word phrases
    const phrases = [];
    for (let i = 0; i < words.length - 1; i++) {
      const phrase2 = words[i] + ' ' + words[i + 1];
      const phrase3 = i < words.length - 2 ? phrase2 + ' ' + words[i + 2] : null;
      
      phrases.push(phrase2);
      if (phrase3) phrases.push(phrase3);
    }

    const phraseFreq = {};
    phrases.forEach(phrase => {
      phraseFreq[phrase] = (phraseFreq[phrase] || 0) + 1;
    });

    return Object.entries(phraseFreq)
      .filter(([phrase, freq]) => freq > 1)
      .sort((a, b) => b[1] - a[1])
      .slice(0, maxPhrases)
      .map(([phrase]) => phrase);
  }

  // Generate summary using extractive summarization
  generateSummary(text, maxSentences = 5) {
    const sentences = this.splitIntoSentences(text);
    if (sentences.length <= maxSentences) return sentences;

    // Score sentences based on word frequency and position
    const wordFreq = this.getWordFrequency(text);
    const sentenceScores = sentences.map((sentence, index) => {
      const words = sentence.toLowerCase().replace(/[^\w\s]/g, ' ').split(/\s+/);
      const score = words.reduce((sum, word) => {
        return sum + (wordFreq[word] || 0);
      }, 0) / words.length;

      // Boost score for sentences at beginning and end
      const positionBoost = index < 2 || index >= sentences.length - 2 ? 1.2 : 1;
      
      return { sentence: sentence.trim(), score: score * positionBoost, index };
    });

    return sentenceScores
      .sort((a, b) => b.score - a.score)
      .slice(0, maxSentences)
      .sort((a, b) => a.index - b.index)
      .map(item => item.sentence);
  }

  // Get word frequency for the text
  getWordFrequency(text) {
    const words = text.toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(word => word.length > 2 && !this.stopWords.has(word));

    const freq = {};
    words.forEach(word => {
      freq[word] = (freq[word] || 0) + 1;
    });

    return freq;
  }

  // Extract action items and important points
  extractActionItems(text) {
    const actionPatterns = [
      /(?:need to|have to|must|should|will|going to|let's|let me)\s+([^.!?]*)/gi,
      /(?:action|todo|task|assignment):\s*([^.!?]*)/gi,
      /(?:follow up|follow-up)\s+(?:on|with)\s+([^.!?]*)/gi
    ];

    const actions = [];
    actionPatterns.forEach(pattern => {
      const matches = text.matchAll(pattern);
      for (const match of matches) {
        if (match[1] && match[1].trim().length > 5) {
          actions.push(match[1].trim());
        }
      }
    });

    return [...new Set(actions)]; // Remove duplicates
  }

  // Extract important topics and themes
  extractTopics(text) {
    const sentences = this.splitIntoSentences(text);
    const topics = new Set();

    // Look for topic indicators
    const topicPatterns = [
      /(?:talking about|discussing|topic|subject|regarding|about)\s+([^.!?,]*)/gi,
      /(?:the main|key|important|primary)\s+([^.!?,]*)/gi
    ];

    topicPatterns.forEach(pattern => {
      const matches = text.matchAll(pattern);
      for (const match of matches) {
        if (match[1] && match[1].trim().length > 3) {
          topics.add(match[1].trim().toLowerCase());
        }
      }
    });

    return Array.from(topics);
  }

  // Structure the transcript with timestamps
  structureTranscript(transcriptData) {
    const structured = {
      metadata: {
        duration: transcriptData.duration || 'Unknown',
        wordCount: transcriptData.text ? transcriptData.text.split(/\s+/).length : 0,
        generatedAt: new Date().toISOString()
      },
      summary: this.generateSummary(transcriptData.text || '', 5),
      keyPoints: this.extractKeyPhrases(transcriptData.text || '', 8),
      actionItems: this.extractActionItems(transcriptData.text || ''),
      topics: this.extractTopics(transcriptData.text || ''),
      fullTranscript: transcriptData.segments || [{ text: transcriptData.text, timestamp: '00:00' }]
    };

    return structured;
  }

  // Format structured data for PDF
  formatForPDF(structuredData, pageTitle) {
    const sections = [];

    // Header
    sections.push({
      type: 'header',
      content: 'Video Transcript Notes',
      fontSize: 20
    });

    // Metadata
    sections.push({
      type: 'metadata',
      content: [
        `Source: ${pageTitle}`,
        `Generated: ${new Date().toLocaleDateString()}`,
        `Word Count: ${structuredData.metadata.wordCount}`,
        `Duration: ${structuredData.metadata.duration}`
      ]
    });

    // Executive Summary
    if (structuredData.summary.length > 0) {
      sections.push({
        type: 'section',
        title: 'Executive Summary',
        content: structuredData.summary.join(' ')
      });
    }

    // Key Points
    if (structuredData.keyPoints.length > 0) {
      sections.push({
        type: 'section',
        title: 'Key Topics & Phrases',
        content: structuredData.keyPoints,
        isList: true
      });
    }

    // Action Items
    if (structuredData.actionItems.length > 0) {
      sections.push({
        type: 'section',
        title: 'Action Items',
        content: structuredData.actionItems,
        isList: true
      });
    }

    // Topics
    if (structuredData.topics.length > 0) {
      sections.push({
        type: 'section',
        title: 'Main Topics Discussed',
        content: structuredData.topics,
        isList: true
      });
    }

    // Full Transcript
    sections.push({
      type: 'section',
      title: 'Full Transcript',
      content: structuredData.fullTranscript,
      isTranscript: true
    });

    return sections;
  }
}

// Export for use in popup.js
window.TextProcessor = TextProcessor;