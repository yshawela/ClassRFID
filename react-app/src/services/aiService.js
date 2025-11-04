import OpenAI from 'openai';
import { AI_CONFIG } from '../config/aiConfig';

// Initialize OpenAI client
const openai = new OpenAI({
  apiKey: import.meta.env.VITE_OPENAI_API_KEY,
  dangerouslyAllowBrowser: true // Only for development - should be server-side in production
});

/**
 * Check essay answer similarity using OpenAI (client-side with fallback)
 * @param {string} studentAnswer - Student's answer (max 25 words)
 * @param {string} teacherAnswer - Teacher's reference answer (max 25 words)
 * @returns {Promise<{similarity: number, feedback: string, strengths: string, improvements: string, aiScore: string, passed: boolean}>}
 */
export const checkEssayAnswer = async (studentAnswer, teacherAnswer) => {
  try {
    console.log('AI Service - checkEssayAnswer called with:', { studentAnswer, teacherAnswer });

    // Validate word count
    const studentWords = studentAnswer.trim().split(/\s+/).filter(Boolean).length;
    const teacherWords = teacherAnswer.trim().split(/\s+/).filter(Boolean).length;

    if (studentWords > AI_CONFIG.MAX_WORDS) {
      return {
        similarity: 0,
        feedback: `Student answer exceeds ${AI_CONFIG.MAX_WORDS} words limit.`,
        strengths: '',
        improvements: `Keep answer concise (max ${AI_CONFIG.MAX_WORDS} words).`,
        aiScore: '0%',
        passed: false
      };
    }

    if (teacherWords > AI_CONFIG.MAX_WORDS) {
      return {
        similarity: 0,
        feedback: `Teacher reference answer exceeds ${AI_CONFIG.MAX_WORDS} words limit.`,
        strengths: '',
        improvements: 'Teacher should provide a more concise reference answer.',
        aiScore: '0%',
        passed: false
      };
    }

    // Check if API key is available
    if (!import.meta.env.VITE_OPENAI_API_KEY) {
      console.warn('OpenAI API key not available, using fallback');
      throw new Error('AI service not configured');
    }

    console.log('AI Service - Calling OpenAI API...');
    
    // Enhanced AI evaluation with multiple analysis methods
    const response = await openai.chat.completions.create({
      model: AI_CONFIG.MODEL,
      messages: [
        {
          role: 'system',
          content: `You are an expert educational evaluator. Analyze student answers for conceptual understanding, not just word matching.

EVALUATION CRITERIA:
1. CONCEPTUAL UNDERSTANDING: Does the student grasp the core concept?
2. LOGICAL REASONING: Does their explanation make sense?
3. KNOWLEDGE DEPTH: Do they understand the underlying principles?
4. THOUGHT PROCESS: Can they explain the concept in their own way?
5. CONCEPTUAL ACCURACY: Are the core ideas correct, even if expressed differently?
6. WRITING QUALITY: Grammar, clarity, and expression
7. COMMUNICATION: How well do they express their understanding?

SCORING GUIDELINES:
- 90-100: Exceptional understanding + excellent writing
- 80-89: Strong understanding + good writing
- 70-79: Good understanding + adequate writing
- 60-69: Basic understanding + needs improvement
- 50-59: Partial understanding + significant gaps
- Below 50: Limited understanding + major issues

RESPONSE FORMAT (JSON):
{
  "similarity": [0-100],
  "feedback": "Brief assessment of thought, sentence creation, and grammar.",
  "strengths": "Key strengths in the answer.",
  "improvements": "Areas for improvement.",
  "aiScore": "[similarity]%",
  "passed": [true/false]
}

FEEDBACK GUIDELINES:
- Keep feedback very concise.
- Focus on key points for strengths and improvements.
- Be direct and actionable.`
        },
        {
          role: 'user',
          content: `Student Answer: "${studentAnswer}"

Teacher Reference: "${teacherAnswer}"

Evaluate the student's understanding and provide a similarity score (0-100) with structured feedback.`
        }
      ],
      temperature: AI_CONFIG.TEMPERATURE,
      max_tokens: AI_CONFIG.MAX_TOKENS
    });

    const content = response.choices[0]?.message?.content || '';
    console.log('OpenAI Response:', content);

    // Parse the JSON response
    let result;
    try {
      result = JSON.parse(content);
    } catch (parseError) {
      console.warn('Failed to parse JSON response, using fallback:', parseError);
      // Fallback: extract similarity from text if JSON parsing fails
      const similarityMatch = content.match(/(\d+)/);
      const similarity = similarityMatch ? parseInt(similarityMatch[1]) : 70;
      result = {
        similarity: Math.min(100, Math.max(0, similarity)),
        feedback: 'Answer shows basic understanding of the topic.',
        strengths: 'Contains relevant keywords.',
        improvements: 'Provide more specific details.',
        aiScore: `${similarity}%`,
        passed: similarity >= AI_CONFIG.MIN_SIMILARITY_THRESHOLD
      };
    }

    // Validate and sanitize the result
    const similarity = Math.min(100, Math.max(0, result.similarity || 0));
    const feedback = result.feedback || 'Answer shows understanding of the topic.';
    const strengths = result.strengths || 'Contains relevant information.';
    const improvements = result.improvements || 'Provide more specific details.';
    const aiScore = result.aiScore || `${similarity}%`;
    const passed = similarity >= AI_CONFIG.MIN_SIMILARITY_THRESHOLD;

    console.log('AI Service - Final result:', { 
      similarity, 
      passed, 
      feedback: feedback.substring(0, 50) + '...',
      strengths: strengths.substring(0, 50) + '...',
      improvements: improvements.substring(0, 50) + '...',
      aiScore
    });

    return {
      similarity,
      feedback,
      strengths,
      improvements,
      aiScore,
      passed
    };

  } catch (error) {
    console.error('Error in AI service:', error);
    
    // Fallback to keyword matching if OpenAI API fails
    console.log('AI Service - Falling back to keyword matching due to error');
    
    const studentWords_lower = studentAnswer.toLowerCase().split(/\s+/).filter(Boolean);
    const teacherWords_lower = teacherAnswer.toLowerCase().split(/\s+/).filter(Boolean);
    
    const commonWords = studentWords_lower.filter(word =>
      teacherWords_lower.includes(word) && word.length > 2
    );
    
    const similarity = Math.min(95, (commonWords.length / Math.max(studentWords_lower.length, teacherWords_lower.length || 1)) * 100);
    
    return {
      similarity: Math.round(similarity),
      feedback: `Answer contains ${commonWords.length} relevant keywords.`,
      strengths: 'Contains relevant keywords.',
      improvements: 'Provide more complete explanation.',
      aiScore: `${Math.round(similarity)}%`,
      passed: similarity >= AI_CONFIG.MIN_SIMILARITY_THRESHOLD
    };
  }
};

/**
 * Validate essay answer format and word count
 * @param {string} answer - The answer to validate
 * @returns {boolean} - Whether the answer is valid
 */
export const validateEssayAnswer = (answer) => {
  if (!answer || typeof answer !== 'string') {
    return false;
  }
  
  const words = answer.trim().split(/\s+/).filter(Boolean).length;
  return words > 0 && words <= AI_CONFIG.MAX_WORDS;
};

/**
 * Get word count for an essay answer
 * @param {string} answer - The answer to count words for
 * @returns {number} - Number of words
 */
export const getWordCount = (answer) => {
  if (!answer || typeof answer !== 'string') {
    return 0;
  }
  
  return answer.trim().split(/\s+/).filter(Boolean).length;
};

/**
 * Health check for AI service
 * @returns {Promise<{status: string, timestamp: string}>}
 */
export const healthCheck = async () => {
  try {
    // Simple health check - just verify API key is available
    if (!import.meta.env.VITE_OPENAI_API_KEY) {
      return {
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        error: 'OpenAI API key not configured'
      };
    }
    
    return {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      service: 'AI Essay Evaluation (Client-side)'
    };
  } catch (error) {
    console.error('AI Service health check failed:', error);
    return {
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: error.message
    };
  }
};