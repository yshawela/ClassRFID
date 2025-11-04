// AI Configuration
// In production, this should be handled by a backend server
// to keep the API key secure and not expose it to the client

export const AI_CONFIG = {
  // Get your API key from: https://platform.openai.com/api-keys
  // Replace with your actual OpenAI API key
  OPENAI_API_KEY: import.meta.env.VITE_OPENAI_API_KEY || '',
  
  // AI Model settings - Using more accurate model
  MODEL: 'gpt-4o-mini', // More accurate and cost-effective than gpt-3.5-turbo
  TEMPERATURE: 0.1, // Lower temperature for more consistent results
  MAX_TOKENS: 500, // More tokens for detailed analysis
  
  // Essay checking settings
  MIN_SIMILARITY_THRESHOLD: 60, // Minimum similarity percentage to pass
  MAX_WORDS: 25, // Maximum words for essay answers
  
  // Enhanced accuracy settings
  USE_EMBEDDINGS: true, // Use embeddings for better semantic comparison
  DETAILED_ANALYSIS: true, // Enable detailed analysis mode
  CONTEXT_AWARENESS: true, // Consider question context in evaluation
  
  // Fallback settings
  ENABLE_FALLBACK: true, // Enable fallback keyword matching if AI fails
  FALLBACK_SIMILARITY_THRESHOLD: 50, // Fallback threshold
}

// Instructions for setting up the API key:
// 1. Get your OpenAI API key from: https://platform.openai.com/api-keys
// 2. Create a .env file in the react-app directory
// 3. Add: VITE_OPENAI_API_KEY=your-actual-api-key-here
// 4. Restart the development server
