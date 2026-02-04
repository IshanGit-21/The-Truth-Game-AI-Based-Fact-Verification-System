// services/geminiService.js - Core AI integration
const { GoogleGenerativeAI } = require('@google/generative-ai');

class GeminiService {
  constructor() {
    this.genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    this.model = this.genAI.getGenerativeModel({
      model: process.env.GEMINI_MODEL || 'gemini-pro',
      generationConfig: {
        temperature: 0.2,
        topP: 0.8,
        topK: 40,
        maxOutputTokens: 1000,
      }
    });
  }

  async analyzeClaim(claim) {
    const startTime = Date.now();
    
    try {
      // System prompt for fact-checking
      const systemPrompt = `You are a professional fact-checker. Analyze this claim for truthfulness.
      Provide a structured response in JSON format with these exact keys:
      {
        "verdict": "TRUE", "FALSE", or "PARTIALLY_TRUE",
        "confidence": number between 0-100,
        "explanation": "concise explanation under 150 words",
        "key_points": ["array", "of", "key", "points"],
        "sources_suggested": ["source1", "source2"],
        "claim_type": "Medical|Science|Political|Health|Environmental|Historical|General"
      }

      Rules:
      1. Be objective and evidence-based
      2. If uncertain, use PARTIALLY_TRUE with moderate confidence
      3. Keep explanation clear and concise
      4. Suggest credible sources for verification`;

      const prompt = `${systemPrompt}\n\nClaim to analyze: "${claim}"\n\nResponse:`;
      
      const result = await this.model.generateContent(prompt);
      const response = await result.response;
      const text = response.text();
      
      // Parse the JSON response
      const parsedResponse = this.parseAIResponse(text);
      
      const processingTime = Date.now() - startTime;
      
      return {
        ...parsedResponse,
        processing_time: processingTime,
        ai_model: process.env.GEMINI_MODEL,
        timestamp: new Date().toISOString(),
        claim_length: claim.length,
        raw_response: text
      };
      
    } catch (error) {
      console.error('Gemini API Error:', error);
      throw new Error(`AI analysis failed: ${error.message}`);
    }
  }

  parseAIResponse(text) {
    try {
      // Extract JSON from the response
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        return this.validateResponse(parsed);
      }
      
      // Fallback parsing for non-JSON responses
      return this.parseTextResponse(text);
      
    } catch (parseError) {
      console.warn('Failed to parse AI response as JSON, using fallback:', parseError);
      return this.parseTextResponse(text);
    }
  }

  validateResponse(response) {
    const requiredFields = ['verdict', 'confidence', 'explanation'];
    const missingFields = requiredFields.filter(field => !response[field]);
    
    if (missingFields.length > 0) {
      throw new Error(`Missing required fields: ${missingFields.join(', ')}`);
    }
    
    // Normalize verdict
    const verdict = response.verdict.toUpperCase();
    const validVerdicts = ['TRUE', 'FALSE', 'PARTIALLY_TRUE'];
    response.verdict = validVerdicts.includes(verdict) ? verdict : 'PARTIALLY_TRUE';
    
    // Ensure confidence is a number between 0-100
    response.confidence = Math.min(100, Math.max(0, Number(response.confidence) || 50));
    
    // Ensure arrays exist
    response.key_points = Array.isArray(response.key_points) ? response.key_points : [];
    response.sources_suggested = Array.isArray(response.sources_suggested) ? response.sources_suggested : [];
    
    return response;
  }

  parseTextResponse(text) {
    // Extract verdict and confidence from text
    const lowerText = text.toLowerCase();
    
    let verdict = 'PARTIALLY_TRUE';
    if (lowerText.includes('false') || lowerText.includes('incorrect') || lowerText.includes('debunked')) {
      verdict = 'FALSE';
    } else if (lowerText.includes('true') || lowerText.includes('correct') || lowerText.includes('accurate')) {
      verdict = 'TRUE';
    }
    
    // Extract confidence from text
    const confidenceMatch = text.match(/(\d{1,3})%?\s*(confidence|certainty|accuracy)/i);
    const confidence = confidenceMatch ? parseInt(confidenceMatch[1]) : 50;
    
    return {
      verdict,
      confidence,
      explanation: text.substring(0, 300), // Truncate if too long
      key_points: [],
      sources_suggested: [],
      claim_type: 'General'
    };
  }

  async enhancedAnalysis(claim) {
    // Multi-step analysis for complex claims
    const steps = [
      this.extractKeyFacts(claim),
      this.checkAgainstKnownFacts(claim),
      this.generateCounterArguments(claim)
    ];
    
    const [keyFacts, factCheck, counterArguments] = await Promise.all(steps);
    
    return {
      key_facts: keyFacts,
      fact_check: factCheck,
      counter_arguments: counterArguments,
      combined_analysis: this.combineAnalyses(keyFacts, factCheck, counterArguments)
    };
  }

  async extractKeyFacts(claim) {
    const prompt = `Extract the key factual claims from this statement: "${claim}"`;
    const result = await this.model.generateContent(prompt);
    const response = await result.response;
    return response.text();
  }
}

module.exports = new GeminiService();