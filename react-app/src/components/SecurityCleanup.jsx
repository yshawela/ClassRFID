import React, { useEffect } from 'react';
import { secureStorage } from '../utils/secureStorage';

// Security cleanup component that runs on app startup
// Removes sensitive data from localStorage to prevent data leaks
const SecurityCleanup = () => {
  useEffect(() => {
    // Clean up any existing sensitive data
    secureStorage.clearAll();
    
    // Additional cleanup for any legacy data
    const legacyKeys = [
      'user',
      'classr:currentQuiz',
      'classr:savedQuizzes',
      'classr:deployedQuizzes',
      'classr:archivedQuizzes',
      'classr:quizAttempts'
    ];
    
    legacyKeys.forEach(key => {
      try {
        localStorage.removeItem(key);
      } catch (error) {
        console.warn('Could not remove legacy key:', key, error);
      }
    });
    
    console.log('Security: Cleaned up sensitive data from localStorage');
  }, []);

  // This component doesn't render anything
  return null;
};

export default SecurityCleanup;
