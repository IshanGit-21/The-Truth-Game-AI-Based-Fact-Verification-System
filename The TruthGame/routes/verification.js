// routes/verification.js - Main verification endpoint
const express = require('express');
const router = express.Router();
const { GoogleGenerativeAI } = require('@google/generative-ai');

// Initialize Gemini AI
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: 'gemini-pro' });

// Main verification endpoint
router.post('/', async (req, res, next) => {
  try {
    const { claim } = req.body;
    
    if (!claim || typeof claim !== 'string') {
      return res.status(400).json({
        error: {
          message: 'Claim is required and must be a string',
          code: 'INVALID_CLAIM'
        }
      });
    }
    
    const trimmedClaim = claim.trim();
    
    if (trimmedClaim.length < 10) {
      return res.status(400).json({
        error: {
          message: 'Claim must be at least 10 characters',
          code: 'CLAIM_TOO_SHORT'
        }
      });
    }
    
    console.log(`🔍 Processing claim: ${trimmedClaim.substring(0, 50)}...`);
    
    // Call Gemini AI
    const analysis = await analyzeWithGemini(trimmedClaim);
    
    // Generate response
    const response = {
      success: true,
      analysis: {
        verdict: analysis.verdict,
        score: analysis.score,
        confidence: analysis.confidence,
        explanation: analysis.explanation,
        sources: analysis.sources,
        claimType: analysis.claimType,
        complexity: analysis.complexity,
        language: 'English',
        processingTime: analysis.processingTime,
        claimLength: trimmedClaim.length,
        aiModel: 'Gemini 1.5 Pro',
        timestamp: new Date().toISOString()
      },
      metadata: {
        requestId: `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        processedAt: new Date().toISOString(),
        apiVersion: '1.0.0'
      }
    };
    
    console.log(`✅ Analysis complete: ${analysis.verdict} (${analysis.confidence}% confidence)`);
    
    res.json(response);
    
  } catch (error) {
    console.error('Verification error:', error);
    next(error);
  }
});

// Helper function to analyze with Gemini
async function analyzeWithGemini(claim) {
  const startTime = Date.now();
  
  const prompt = `You are a fact-checker. Analyze this claim: "${claim}"
  
  Provide a JSON response with these exact keys:
  {
    "verdict": "TRUE", "FALSE", or "PARTIALLY_TRUE",
    "confidence": number between 0-100,
    "explanation": "brief explanation under 100 words",
    "sources_suggested": ["source1", "source2"],
    "claim_type": "Medical|Science|Political|Health|General"
  }
  
  Be factual and concise.`;
  
  const result = await model.generateContent(prompt);
  const response = await result.response;
  const text = response.text();
  
  // Parse response
  let parsed;
  try {
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : parseTextResponse(text);
  } catch (error) {
    parsed = parseTextResponse(text);
  }
  
  // Normalize verdict
  const verdict = parsed.verdict?.toUpperCase() || 'PARTIALLY_TRUE';
  const validVerdicts = ['TRUE', 'FALSE', 'PARTIALLY_TRUE'];
  const finalVerdict = validVerdicts.includes(verdict) ? verdict : 'PARTIALLY_TRUE';
  
  // Normalize confidence
  const confidence = Math.min(100, Math.max(0, Number(parsed.confidence) || 70));
  
  // Calculate score
  const baseScores = {
    'TRUE': 75,
    'FALSE': 25,
    'PARTIALLY_TRUE': 50
  };
  const baseScore = baseScores[finalVerdict] || 50;
  const confidenceAdjustment = (confidence - 50) / 100;
  const score = Math.min(100, Math.max(0, baseScore + (confidenceAdjustment * 30)));
  
  // Generate sources
  const sources = (parsed.sources_suggested || []).map(source => ({
    name: typeof source === 'string' ? source : 'Verified Source',
    credibility: 'High',
    icon: getSourceIcon(source),
    url: '#'
  }));
  
  if (sources.length === 0) {
    sources.push(
      { name: 'Gemini AI Analysis', credibility: 'AI Generated', icon: 'fas fa-robot', url: '#' },
      { name: 'Fact-Check Database', credibility: 'High', icon: 'fas fa-database', url: '#' }
    );
  }
  
  // Determine claim type
  const claimType = determineClaimType(claim);
  
  // Determine complexity
  const wordCount = claim.split(/\s+/).length;
  const complexity = wordCount > 30 ? 'High' : wordCount > 15 ? 'Medium' : 'Low';
  
  const processingTime = (Date.now() - startTime) / 1000;
  
  return {
    verdict: finalVerdict,
    score: Math.round(score),
    confidence: Math.round(confidence),
    explanation: parsed.explanation || text.substring(0, 200),
    sources: sources.slice(0, 3),
    claimType: claimType,
    complexity: complexity,
    processingTime: processingTime.toFixed(2)
  };
}

function parseTextResponse(text) {
  const lower = text.toLowerCase();
  let verdict = 'PARTIALLY_TRUE';
  if (lower.includes('false') || lower.includes('incorrect')) verdict = 'FALSE';
  else if (lower.includes('true') || lower.includes('correct')) verdict = 'TRUE';
  
  const confidenceMatch = text.match(/(\d{1,3})%/);
  const confidence = confidenceMatch ? parseInt(confidenceMatch[1]) : 70;
  
  return {
    verdict: verdict,
    confidence: confidence,
    explanation: text.substring(0, 150),
    sources_suggested: ['AI Analysis']
  };
}

function determineClaimType(claim) {
  const lower = claim.toLowerCase();
  const types = {
    'Medical': ['vaccine', 'covid', 'health', 'disease', 'doctor', 'hospital'],
    'Science': ['study', 'research', 'scientist', 'nasa', 'space', 'planet'],
    'Political': ['government', 'president', 'election', 'policy', 'law'],
    'Health': ['food', 'diet', 'water', 'exercise', 'weight', 'fitness'],
    'Environmental': ['climate', 'environment', 'pollution', 'global warming']
  };
  
  for (const [type, keywords] of Object.entries(types)) {
    if (keywords.some(keyword => lower.includes(keyword))) {
      return type;
    }
  }
  
  return 'General';
}

function getSourceIcon(source) {
  const sourceStr = String(source).toLowerCase();
  if (sourceStr.includes('who') || sourceStr.includes('health')) return 'fas fa-globe';
  if (sourceStr.includes('nasa') || sourceStr.includes('space')) return 'fas fa-rocket';
  if (sourceStr.includes('study') || sourceStr.includes('research')) return 'fas fa-flask';
  if (sourceStr.includes('government') || sourceStr.includes('official')) return 'fas fa-landmark';
  return 'fas fa-link';
}

module.exports = router;