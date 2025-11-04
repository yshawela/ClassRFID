// Secure Storage Utility
// Provides encrypted localStorage for sensitive data

// Simple encryption key (in production, this should be derived from user session)
const ENCRYPTION_KEY = 'classr_secure_key_2024';

// Simple XOR encryption (for basic obfuscation - not cryptographically secure)
// In production, use proper encryption libraries like crypto-js
function simpleEncrypt(text, key) {
  if (!text) return '';
  let result = '';
  for (let i = 0; i < text.length; i++) {
    result += String.fromCharCode(text.charCodeAt(i) ^ key.charCodeAt(i % key.length));
  }
  return btoa(result); // Base64 encode
}

function simpleDecrypt(encryptedText, key) {
  if (!encryptedText) return '';
  try {
    const decoded = atob(encryptedText); // Base64 decode
    let result = '';
    for (let i = 0; i < decoded.length; i++) {
      result += String.fromCharCode(decoded.charCodeAt(i) ^ key.charCodeAt(i % key.length));
    }
    return result;
  } catch (error) {
    console.error('Decryption error:', error);
    return '';
  }
}

// Sanitize user data to remove sensitive information
function sanitizeUserData(user) {
  if (!user) return null;
  
  // Only keep essential data for UI purposes
  return {
    id: user.id || user.uid,
    uid: user.uid || user.id,
    email: user.email ? user.email.split('@')[0] + '@***' : '', // Mask email
    role: user.role,
    username: user.username,
    // Remove sensitive personal information
    // firstName, middleName, lastName, idNumber are removed
  };
}

// Secure storage functions
export const secureStorage = {
  // Store user data with encryption and sanitization
  setUser: (user) => {
    try {
      const sanitized = sanitizeUserData(user);
      const encrypted = simpleEncrypt(JSON.stringify(sanitized), ENCRYPTION_KEY);
      localStorage.setItem('user_secure', encrypted);
      
      // Remove old unencrypted data
      localStorage.removeItem('user');
    } catch (error) {
      console.error('Error storing user data securely:', error);
    }
  },

  // Get user data with decryption
  getUser: () => {
    try {
      const encrypted = localStorage.getItem('user_secure');
      if (!encrypted) return null;
      
      const decrypted = simpleDecrypt(encrypted, ENCRYPTION_KEY);
      return JSON.parse(decrypted);
    } catch (error) {
      console.error('Error retrieving user data:', error);
      return null;
    }
  },

  // Remove user data
  removeUser: () => {
    try {
      localStorage.removeItem('user_secure');
      localStorage.removeItem('user'); // Clean up old data
    } catch (error) {
      console.error('Error removing user data:', error);
    }
  },

  // Store quiz data without sensitive information
  setQuizData: (key, data) => {
    try {
      // Remove answer keys and sensitive quiz information
      const sanitized = {
        ...data,
        // Remove sensitive quiz data
        questions: data.questions?.map(q => ({
          id: q.id,
          text: q.text || q.question,
          type: q.type,
          options: q.options,
          points: q.points,
          explanation: q.explanation,
          // Remove answer keys and correct answers
          // correctAnswer, correctIndex, correctIndexes, answerKey are removed
        })) || [],
        // Keep only non-sensitive metadata
        id: data.id,
        name: data.name,
        description: data.description,
        status: data.status,
        maxAttempts: data.maxAttempts,
        timeMode: data.timeMode,
        totalTimeMinutes: data.totalTimeMinutes,
        perQuestionSeconds: data.perQuestionSeconds,
        passPercentage: data.passPercentage,
        allowSkip: data.allowSkip,
        allowGoBack: data.allowGoBack,
        activated: data.activated,
        deployedTo: data.deployedTo,
        // Remove sensitive timestamps and owner information
        // deployedAt, deactivatedAt, archivedAt, ownerUid are removed
      };
      
      localStorage.setItem(key, JSON.stringify(sanitized));
    } catch (error) {
      console.error('Error storing quiz data:', error);
    }
  },

  // Get quiz data
  getQuizData: (key) => {
    try {
      const data = localStorage.getItem(key);
      return data ? JSON.parse(data) : null;
    } catch (error) {
      console.error('Error retrieving quiz data:', error);
      return null;
    }
  },

  // Remove quiz data
  removeQuizData: (key) => {
    try {
      localStorage.removeItem(key);
    } catch (error) {
      console.error('Error removing quiz data:', error);
    }
  },

  // Clear all sensitive data
  clearAll: () => {
    try {
      // Remove all sensitive keys
      const sensitiveKeys = [
        'user',
        'user_secure',
        'classr:currentQuiz',
        'classr:savedQuizzes',
        'classr:deployedQuizzes',
        'classr:archivedQuizzes'
      ];
      
      sensitiveKeys.forEach(key => {
        localStorage.removeItem(key);
      });
    } catch (error) {
      console.error('Error clearing sensitive data:', error);
    }
  }
};

// Export individual functions for convenience
export const { setUser, getUser, removeUser, setQuizData, getQuizData, removeQuizData, clearAll } = secureStorage;
