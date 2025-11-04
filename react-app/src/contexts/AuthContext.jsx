import React, { createContext, useContext, useState, useEffect } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../services/firebase';
import { secureStorage } from '../utils/secureStorage';


const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Keep UI responsive by restoring from secure storage while Firebase initializes
  useEffect(() => {
    const storedUser = secureStorage.getUser();
    if (storedUser) {
      setUser(storedUser);
    }
  }, []);

  // Subscribe to Firebase auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        const enriched = await fetchUserProfile(fbUser);
        setUser(enriched);
        secureStorage.setUser(enriched);
      } else {
        setUser(null);
        secureStorage.removeUser();
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const fetchUserProfile = async (firebaseUser) => {
    try {
      const snapshot = await getDoc(doc(db, 'users', firebaseUser.uid));
      const profile = snapshot.exists() ? snapshot.data() : {};
      const role = profile.role || 'student';
      const firstName = profile.first_name || '';
      const middleName = profile.middle_name || '';
      const lastName = profile.last_name || '';
      const idNumber = profile.id_number || '';

      // Username rules: teachers => "Teacher LastName"; students => first_name; fallback to email local part
      let derivedUsername = profile.username;
      if (!derivedUsername) {
        if (role === 'teacher') {
          derivedUsername = lastName ? `Teacher ${lastName}` : 'Teacher';
        } else {
          derivedUsername = firstName || (firebaseUser.email ? firebaseUser.email.split('@')[0] : firebaseUser.uid.slice(0, 8));
        }
      }

      return {
        id: firebaseUser.uid,
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        role,
        username: derivedUsername,
        firstName,
        middleName,
        lastName,
        idNumber
      };
    } catch (e) {
      const fallbackUsername = firebaseUser.email ? firebaseUser.email.split('@')[0] : 'user';
      return { id: firebaseUser.uid, uid: firebaseUser.uid, email: firebaseUser.email, role: 'student', username: fallbackUsername };
    }
  };

  const login = async (email, password) => {
    try {
      const credential = await signInWithEmailAndPassword(auth, email, password);
      const enriched = await fetchUserProfile(credential.user);
      setUser(enriched);
      secureStorage.setUser(enriched);
      return { success: true, user: enriched };
    } catch (error) {
      return { success: false, error: error.message };
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } finally {
      setUser(null);
      secureStorage.removeUser();
    }
  };

  const updateUser = async (updatedUser) => {
    setUser(updatedUser);
    secureStorage.setUser(updatedUser);
    try {
      if (updatedUser?.uid || updatedUser?.id) {
        const uid = updatedUser.uid || updatedUser.id;
        await setDoc(doc(db, 'users', uid), {
          username: updatedUser.username,
          role: updatedUser.role,
          first_name: updatedUser.firstName,
          middle_name: updatedUser.middleName,
          last_name: updatedUser.lastName,
          id_number: updatedUser.idNumber
        }, { merge: true });
      }
    } catch {}
  };

  // Admin functionality removed - user registration not supported

  // Removed mock auth helpers in favor of Firebase Auth + Firestore

  const value = {
    user,
    login,
    logout,
    updateUser,
    loading,
    isAuthenticated: !!user,
    isTeacher: user?.role === 'teacher',
    isStudent: user?.role === 'student'
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};