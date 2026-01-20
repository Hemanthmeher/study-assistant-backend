const express = require('express');
const multer = require('multer');
const path = require('path');
const dotenv = require('dotenv');
const mammoth = require('mammoth');
const pdfParse = require('pdf-parse');
const Groq = require('groq-sdk');

dotenv.config();

const app = express();
const PORT = 3000;

// Configure Groq API (FREE!)
const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY
});

// Allowed file types
const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
];

const MAX_FILE_SIZE = 30 * 1024 * 1024; // 30MB
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (req, file, cb) => {
    if (ALLOWED_MIME_TYPES.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Invalid file type'));
  },
});

// Serve frontend
app.use(express.static(path.join(__dirname, 'public')));

// Helper: Convert Buffer to Text
async function extractTextFromFile(file) {
  const mime = file.mimetype;

  if (mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    const result = await mammoth.extractRawText({ buffer: file.buffer });
    return result.value;
  }

  if (mime === 'application/pdf') {
    const data = await pdfParse(file.buffer);
    return data.text;
  }

  if (mime === 'text/plain') {
    return file.buffer.toString('utf-8');
  }

  return '';
}

// Helper: Groq summarization (FREE & FAST!)
async function summarizeWithGroq(text, format) {
  try {
    let userPrompt = '';

    if (format === 'paragraphs') {
      userPrompt = 'Summarize the following text in a concise paragraph:\n\n' + text.slice(0, 15000);
    } else if (format === 'bullets') {
      userPrompt = 'Summarize the following text as clear bullet points:\n\n' + text.slice(0, 15000);
    } else if (format === 'detailed') {
      userPrompt = 'Give a detailed summary of the following text:\n\n' + text.slice(0, 15000);
    } else {
      userPrompt = 'Summarize this text:\n\n' + text.slice(0, 15000);
    }

    console.log('🔄 Calling Groq API (FREE & SUPER FAST)...');
    
    const chatCompletion = await groq.chat.completions.create({
      messages: [
        {
          role: "system",
          content: "You are a helpful assistant that creates clear and concise summaries."
        },
        {
          role: "user",
          content: userPrompt
        }
      ],
      model: "llama-3.3-70b-versatile", // Fast and powerful free model
      temperature: 0.5,
      max_tokens: 2048,
    });

    const summary = chatCompletion.choices[0]?.message?.content || "No summary generated";
    console.log('✅ Groq API response received!');
    return summary;

  } catch (error) {
    console.error('❌ Groq API Error:', error.message);
    throw new Error(`Groq API Error: ${error.message}`);
  }
}

// Route: Process file and summarize
app.post('/api/process', upload.single('file'), async (req, res) => {
  try {
    const file = req.file;
    const format = req.body.format || 'bullets';

    if (!file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    console.log(`📄 Processing file: ${file.originalname}`);
    
    const textContent = await extractTextFromFile(file);
    
    if (!textContent || textContent.trim().length === 0) {
      return res.status(400).json({ error: 'No text content found in file' });
    }

    console.log(`📝 Text length: ${textContent.length} characters`);

    const summary = await summarizeWithGroq(textContent, format);

    return res.json({ summary });
    
  } catch (err) {
    console.error('❌ Error in /api/process:', err);
    
    if (err.message === 'File too large') {
      return res.status(400).json({ error: 'File size exceeds 30MB limit.' });
    }
    if (err.message === 'Invalid file type') {
      return res.status(400).json({ error: 'Unsupported file type.' });
    }
    
    return res.status(500).json({ 
      error: 'Error processing file: ' + err.message
    });
  }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Server is running' });
});

// Test Groq API endpoint
app.get('/api/test-groq', async (req, res) => {
  try {
    console.log('🧪 Testing Groq API...');
    
    const chatCompletion = await groq.chat.completions.create({
      messages: [
        {
          role: "user",
          content: "Say hello in one sentence!"
        }
      ],
      model: "llama-3.3-70b-versatile",
    });

    const response = chatCompletion.choices[0]?.message?.content || "No response";
    console.log('✅ Groq test successful:', response);
    
    res.json({ 
      success: true, 
      message: 'Groq API is working!',
      response: response
    });
    
  } catch (error) {
    console.error('❌ Groq test failed:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message
    });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`✅ Server running at http://localhost:${PORT}`);
  console.log(`🚀 Using FREE Groq API (Super Fast!)`);
  console.log(`🧪 Test endpoint: http://localhost:${PORT}/api/test-groq`);
});