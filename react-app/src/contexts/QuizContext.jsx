import React, { createContext, useContext, useState, useEffect } from 'react'
import { useAuth } from './AuthContext'
import { useClassData } from './ClassDataContext'
import { db } from '../services/firebase'
import { collection, doc, onSnapshot, setDoc, deleteDoc, serverTimestamp, getDocs, getDoc, query, where } from 'firebase/firestore'
import { secureStorage } from '../utils/secureStorage'

const QuizContext = createContext()

export const useQuiz = () => {
  const context = useContext(QuizContext)
  if (!context) {
    throw new Error('useQuiz must be used within a QuizProvider')
  }
  return context
}

export const QuizProvider = ({ children }) => {
  const { user } = useAuth()
  const { classes } = useClassData()
  const [deployedQuizzes, setDeployedQuizzes] = useState([])
  const [archivedQuizzes, setArchivedQuizzes] = useState([])
  const [savedQuizzes, setSavedQuizzes] = useState([])
  const [quizAttempts, setQuizAttempts] = useState([])

  // Sync deployed quizzes from Firestore - for teachers: their own quizzes, for students: all teachers' quizzes
  useEffect(() => {
    if (!user?.uid) return
    
    const isStudent = user.role === 'student'
    
    if (isStudent) {
      // For students, load quizzes from all teachers whose classes they're enrolled in
      const allClasses = Object.values(classes).flat()
      const unsubs = []
      
      allClasses.forEach(classData => {
        const ownerUid = classData.ownerUid || user.uid
        const ref = collection(db, 'users', ownerUid, 'quizzes')
        console.log('Setting up quiz listener for teacher:', ownerUid, 'class:', classData.name)
        
        const unsub = onSnapshot(ref, (snap) => {
          const deployed = []
          const archived = []
          const saved = []
          
          snap.forEach(d => {
            const data = d.data() || {}
            const quiz = { id: d.id, ...data, ownerUid } // Include ownerUid for reference
            
            // Only include quizzes deployed to classes the student is enrolled in
            if (data.deployedTo && allClasses.some(c => c.id === data.deployedTo)) {
              // Always add to saved list (all deployed quizzes should be visible to students)
              saved.push(quiz)
              
              // Categorize for other lists
              // IMPORTANT: For students, include BOTH active and deactivated quizzes under 'deployed'
              // so the UI can show deactivated ones under Past Quizzes.
              if (data.status === 'deployed') {
                deployed.push(quiz)
              } else if (data.status === 'archived') {
                archived.push(quiz)
              }
            }
          })
          
          // Merge with existing quizzes from other teachers
          setDeployedQuizzes(prev => {
            const filtered = prev.filter(q => q.ownerUid !== ownerUid)
            return [...filtered, ...deployed]
          })
          setArchivedQuizzes(prev => {
            const filtered = prev.filter(q => q.ownerUid !== ownerUid)
            return [...filtered, ...archived]
          })
          setSavedQuizzes(prev => {
            const filtered = prev.filter(q => q.ownerUid !== ownerUid)
            return [...filtered, ...saved]
          })
        }, (error) => {
          console.error('Firestore quiz listener error for teacher:', ownerUid, error)
        })
        
        unsubs.push(unsub)
      })
      
      return () => { unsubs.forEach(fn => fn()) }
    } else {
      // For teachers, load only their own quizzes (original behavior)
      const base = collection(db, 'users', user.uid, 'quizzes')
      const unsub = onSnapshot(base, (snap) => {
        const deployed = []
        const archived = []
        const saved = []
        
        snap.forEach(async d => {
          const data = d.data() || {}
          const quiz = { id: d.id, ...data }
          
          // Debug: Log quiz data loaded from Firebase
          console.log('QuizContext: Loaded quiz from Firebase:', {
            id: quiz.id,
            name: quiz.name,
            status: quiz.status,
            activated: quiz.activated,
            deployedTo: quiz.deployedTo,
            deployedAt: quiz.deployedAt,
            deactivatedAt: quiz.deactivatedAt,
            archivedAt: quiz.archivedAt,
            isSplit: quiz.isSplit,
            maxAttempts: quiz.maxAttempts
          })
          
          // If this is a split quiz, load questions from chunks
          if (quiz.isSplit && (!quiz.questions || quiz.questions.length === 0)) {
            try {
              const splitQuestions = await loadSplitQuizQuestions(quiz.id)
              quiz.questions = splitQuestions
              console.log(`QuizContext: Loaded ${splitQuestions.length} questions from split documents for quiz ${quiz.id}`)
            } catch (error) {
              console.error('Error loading split quiz questions:', error)
              quiz.questions = []
            }
          }
          
          if (quiz.questions && quiz.questions.length > 0) {
            console.log('QuizContext: Quiz questions:', quiz.questions.map(q => ({
              id: q.id,
              type: q.type,
              correctIndex: q.correctIndex,
              correctIndexes: q.correctIndexes,
              hasCorrectIndex: q.correctIndex !== undefined,
              hasCorrectIndexes: Array.isArray(q.correctIndexes),
              answerKey: q.answerKey,
              hasAnswerKey: q.answerKey !== null && q.answerKey !== ''
            })))
          }
          
          // Always add to saved list (all quizzes should be visible)
          saved.push(quiz)
          
          // Categorize for other lists
          if (data.status === 'deployed') {
            // Include both active and deactivated deployed quizzes
            deployed.push(quiz)
          } else if (data.status === 'archived') {
            archived.push(quiz)
          }
        })
        
        console.log('QuizContext: Teacher quiz data loaded:', {
          deployed: deployed.length,
          archived: archived.length,
          saved: saved.length,
          deployedQuizzes: deployed.map(q => ({ name: q.name, activated: q.activated, deployedTo: q.deployedTo, status: q.status })),
          archivedQuizzes: archived.map(q => ({ name: q.name, activated: q.activated, deployedTo: q.deployedTo, status: q.status }))
        })
        
        setDeployedQuizzes(deployed)
        setArchivedQuizzes(archived)
        setSavedQuizzes(saved)
      }, (error) => {
        console.error('Firestore quiz listener error:', error)
      })
      return () => unsub()
    }
  }, [user?.uid, user?.role, classes])

  // Sync quiz attempts from Firestore
  useEffect(() => {
    if (!user?.uid) return
    
    const isStudent = user.role === 'student'
    
    if (isStudent) {
      // For students, load attempts from all teachers whose quizzes they can take
      const allClasses = Object.values(classes).flat()
      const unsubs = []
      
      // Get unique teacher UIDs from all deployed quizzes
      const allDeployed = [...deployedQuizzes, ...archivedQuizzes]
      const uniqueTeacherUids = [...new Set(allDeployed.map(q => q.ownerUid).filter(Boolean))]
      
      console.log('Student quiz attempt loading: Setting up listeners for teachers:', uniqueTeacherUids)
      
      uniqueTeacherUids.forEach(ownerUid => {
        // For students, we need to query only their own attempts
        const ref = collection(db, 'users', ownerUid, 'quizAttempts')
        const q = query(ref, where('studentEmail', '==', user.email))
        console.log('Setting up quiz attempts listener for teacher:', ownerUid, 'student:', user.email)
        
        const unsub = onSnapshot(q, (snap) => {
          const attempts = snap.docs.map(d => ({ id: d.id, ...d.data() }))
          console.log('Quiz attempts updated for teacher:', ownerUid, 'count:', attempts.length, 'attempts:', attempts.map(a => ({ id: a.id, studentEmail: a.studentEmail, quizId: a.quizId, status: a.status })))
          
          // Merge with existing attempts from other teachers
          setQuizAttempts(prev => {
            const filtered = prev.filter(a => a.ownerUid !== ownerUid)
            const merged = [...filtered, ...attempts]
            
            // Remove duplicates based on id and timestamp
            const uniqueAttempts = merged.reduce((acc, current) => {
              const existing = acc.find(attempt => 
                attempt.id === current.id || 
                (attempt.studentEmail === current.studentEmail && 
                 attempt.quizId === current.quizId && 
                 Math.abs(new Date(attempt.timestamp).getTime() - new Date(current.timestamp).getTime()) < 1000)
              )
              if (!existing) {
                acc.push(current)
              }
              return acc
            }, [])
            
            return uniqueAttempts
          })
        }, (error) => {
          console.error('Firestore quiz attempts listener error for teacher:', ownerUid, error)
        })
        
        unsubs.push(unsub)
      })
      
      return () => { unsubs.forEach(fn => fn()) }
    } else {
      // For teachers, load only their own quiz attempts
      const ref = collection(db, 'users', user.uid, 'quizAttempts')
      const unsub = onSnapshot(ref, (snap) => {
        const attempts = snap.docs.map(d => ({ id: d.id, ...d.data() }))
        console.log('Quiz attempts updated for teacher:', user.uid, 'count:', attempts.length)
        setQuizAttempts(attempts)
      }, (error) => {
        console.error('Firestore quiz attempts listener error:', error)
      })
      return () => unsub()
    }
  }, [user?.uid, user?.role, classes, deployedQuizzes, archivedQuizzes])

  // Firebase quiz operations
  // Function to load questions from split quiz documents
  const loadSplitQuizQuestions = async (quizId) => {
    if (!user?.uid) return []
    
    try {
      const chunksRef = collection(db, 'users', user.uid, 'quizzes', quizId, 'questionChunks')
      const chunksSnap = await getDocs(chunksRef)
      
      const allQuestions = []
      const chunks = []
      
      chunksSnap.forEach(doc => {
        const data = doc.data()
        chunks.push({ index: data.chunkIndex, questions: data.questions })
      })
      
      // Sort chunks by index and combine questions
      chunks.sort((a, b) => a.index - b.index)
      chunks.forEach(chunk => {
        allQuestions.push(...chunk.questions)
      })
      
      console.log(`Loaded ${allQuestions.length} questions from ${chunks.length} chunks for quiz ${quizId}`)
      return allQuestions
      
    } catch (error) {
      console.error('Error loading split quiz questions:', error)
      return []
    }
  }

  // Function to save large quizzes by splitting questions into separate documents
  const saveQuizAsSplitDocuments = async (quizData, questions) => {
    if (!user?.uid) return null
    
    try {
      console.log('Saving large quiz as split documents...')
      
      // Calculate how many questions per document (aim for ~800KB per document)
      const maxQuestionsPerDoc = Math.floor(questions.length / Math.ceil(questions.length / 5)) || 1
      const questionChunks = []
      
      for (let i = 0; i < questions.length; i += maxQuestionsPerDoc) {
        questionChunks.push(questions.slice(i, i + maxQuestionsPerDoc))
      }
      
      console.log(`Splitting ${questions.length} questions into ${questionChunks.length} chunks`)
      
      // Create main quiz document without questions
      const mainQuizData = {
        ...quizData,
        questions: [], // Empty questions array
        questionChunks: questionChunks.length, // Store number of chunks
        isSplit: true // Flag to indicate this is a split quiz
      }
      
      let quizId = quizData.id
      if (!quizId) {
        // Create new quiz
        const ref = doc(collection(db, 'users', user.uid, 'quizzes'))
        await setDoc(ref, mainQuizData)
        quizId = ref.id
        console.log('Main quiz document created:', quizId)
      } else {
        // Update existing quiz
        const ref = doc(db, 'users', user.uid, 'quizzes', quizId)
        await setDoc(ref, mainQuizData, { merge: true })
        console.log('Main quiz document updated:', quizId)
      }
      
      // Save question chunks as separate documents
      for (let i = 0; i < questionChunks.length; i++) {
        const chunkRef = doc(collection(db, 'users', user.uid, 'quizzes', quizId, 'questionChunks'))
        await setDoc(chunkRef, {
          chunkIndex: i,
          questions: questionChunks[i],
          quizId: quizId,
          createdAt: serverTimestamp()
        })
        console.log(`Question chunk ${i + 1}/${questionChunks.length} saved`)
      }
      
      console.log('Large quiz saved successfully as split documents:', quizId)
      return quizId
      
    } catch (error) {
      console.error('Error saving split quiz:', error)
      throw new Error(`Failed to save large quiz: ${error.message}`)
    }
  }

  const saveQuiz = async (quiz) => {
    if (!user?.uid) return null
    try {
      console.log('Saving quiz to Firebase:', quiz)
      
      // Clean and validate questions array
      let cleanQuestions = []
      if (Array.isArray(quiz.questions)) {
        cleanQuestions = quiz.questions.map((q, index) => {
          if (!q || typeof q !== 'object') {
            console.warn(`Invalid question at index ${index}:`, q)
            return null
          }
          return {
            id: q.id || `q_${index}`,
            text: String(q.text || q.question || ''),
            question: String(q.question || q.text || ''), // Keep both for compatibility
            type: String(q.type || 'mc'), // Use shorter type names
            options: Array.isArray(q.options) ? q.options.map(opt => String(opt || '')) : [],
            // Preserve the original correct answer fields without overriding, but ensure no undefined values
            correctAnswer: q.correctAnswer !== undefined ? q.correctAnswer : null,
            correctIndex: q.correctIndex !== undefined ? q.correctIndex : null,
            correctIndexes: q.correctIndexes !== undefined ? q.correctIndexes : null,
            // Preserve essay answer key for AI checking
            answerKey: q.answerKey !== undefined ? String(q.answerKey || '') : null,
            points: Number(q.points) || 1,
            explanation: String(q.explanation || '')
          }
        }).filter(q => q !== null)
      }
      
      console.log('Cleaned questions:', cleanQuestions.length, 'questions')
      console.log('QuizContext: Original questions:', quiz.questions)
      console.log('QuizContext: Cleaned questions:', cleanQuestions)
      
      // Debug: Check if correct answer fields are preserved
      cleanQuestions.forEach((q, i) => {
        if (q.type === 'mc') {
          console.log(`QuizContext: Question ${i} correct answers:`, {
            correctIndex: q.correctIndex,
            correctIndexes: q.correctIndexes,
            hasCorrectIndex: q.correctIndex !== undefined,
            hasCorrectIndexes: Array.isArray(q.correctIndexes)
          })
        } else if (q.type === 'essay') {
          console.log(`QuizContext: Question ${i} essay answer key:`, {
            answerKey: q.answerKey,
            hasAnswerKey: q.answerKey !== null && q.answerKey !== '',
            answerKeyLength: q.answerKey ? q.answerKey.length : 0
          })
        }
      })
      
      // Clean the quiz data to ensure it's Firestore-compatible
      // Optimize data structure to reduce document size
      const quizData = {
        id: quiz.id,
        name: quiz.name || '',
        description: quiz.description || '',
        questions: cleanQuestions,
        questionOrder: quiz.questionOrder || 'fixed',
        instructions: quiz.instructions || '',
        passPercentage: Number(quiz.passPercentage) || 60,
        // Use shorter default messages to save space
        passMessage: quiz.passMessage || 'Great job! You passed!',
        failMessage: quiz.failMessage || "Good effort! Review and try again!",
        maxAttempts: Number(quiz.maxAttempts) || 1,
        timeMode: quiz.timeMode || 'total',
        totalTimeMinutes: Number(quiz.totalTimeMinutes) || 60,
        perQuestionSeconds: Number(quiz.perQuestionSeconds) || 60,
        activationHours: Number(quiz.activationHours) || 5,
        allowSkip: Boolean(quiz.allowSkip),
        allowGoBack: Boolean(quiz.allowGoBack),
        activated: Boolean(quiz.activated),
        deployedTo: quiz.deployedTo || null,
        deployedAt: quiz.deployedAt || null,
        status: quiz.status || 'saved',
        savedAt: quiz.savedAt || new Date().toISOString(),
        ownerUid: user.uid,
        updatedAt: serverTimestamp(),
        createdAt: quiz.createdAt || serverTimestamp()
      }
      
      console.log('Processed quiz data:', quizData)
      
      // Check document size (Firestore limit is 1MB)
      const dataSize = JSON.stringify(quizData).length
      const questionsSize = JSON.stringify(cleanQuestions).length
      console.log('Document size breakdown:')
      console.log('- Total document:', dataSize, 'characters (', Math.round(dataSize/1000), 'KB )')
      console.log('- Questions only:', questionsSize, 'characters (', Math.round(questionsSize/1000), 'KB )')
      console.log('- Number of questions:', cleanQuestions.length)
      console.log('- Average question size:', Math.round(questionsSize/cleanQuestions.length), 'characters per question')
      
      if (dataSize > 950000) { // 950KB limit to be safe (Firestore limit is 1MB)
        console.error('Document too large for Firestore:', dataSize, 'characters')
        console.log('Attempting to split quiz into multiple documents...')
        
        // Try to save as split documents
        return await saveQuizAsSplitDocuments(quizData, cleanQuestions)
      }
      
      if (quiz.id) {
        // Update existing quiz
        const ref = doc(db, 'users', user.uid, 'quizzes', quiz.id)
        await setDoc(ref, quizData, { merge: true })
        console.log('Quiz updated successfully:', quiz.id)
        return quiz.id
      } else {
        // Create new quiz
        const ref = doc(collection(db, 'users', user.uid, 'quizzes'))
        await setDoc(ref, quizData)
        console.log('Quiz created successfully:', ref.id)
        return ref.id
      }
    } catch (error) {
      console.error('Error saving quiz to Firebase:', error)
      console.error('Error details:', error.message, error.code)
      console.error('Quiz data that failed:', quizData)
      console.error('Quiz questions count:', quizData.questions?.length)
      console.error('Quiz data size:', JSON.stringify(quizData).length, 'characters')
      
      // Check for specific Firestore errors
      if (error.code === 'permission-denied') {
        console.error('Permission denied - check Firestore security rules')
      } else if (error.code === 'invalid-argument') {
        console.error('Invalid argument - check data types and structure')
      } else if (error.code === 'resource-exhausted') {
        console.error('Resource exhausted - document might be too large')
      } else if (error.code === 'unavailable') {
        console.error('Service unavailable - network or Firebase issue')
      }
      
      return null
    }
  }

  const deleteQuizAttempts = async (quizId, ownerUidOverride) => {
    try {
      const owner = ownerUidOverride || user?.uid
      if (!owner) return 0
      const ref = collection(db, 'users', owner, 'quizAttempts')
      const q = query(ref, where('quizId', '==', quizId))
      const snap = await getDocs(q)
      let count = 0
      for (const d of snap.docs) {
        await deleteDoc(doc(db, 'users', owner, 'quizAttempts', d.id))
        count++
      }
      console.log('deleteQuizAttempts removed', count, 'attempts for quiz', quizId)
      return count
    } catch (e) {
      console.error('Error deleting quiz attempts:', e)
      return 0
    }
  }

  const deleteQuiz = async (quizId) => {
    if (!user?.uid) return false
    try {
      const ref = doc(db, 'users', user.uid, 'quizzes', quizId)
      await deleteDoc(ref)
      await deleteQuizAttempts(quizId, user.uid)
      return true
    } catch (error) {
      console.error('Error deleting quiz from Firebase:', error)
      return false
    }
  }

  // Check if there's already an active quiz for a specific class
  const hasActiveQuizForClass = (classId) => {
    const activeQuizzes = deployedQuizzes.filter(quiz => 
      quiz.deployedTo === classId && 
      quiz.activated && 
      isQuizActive(quiz)
    )
    return activeQuizzes.length > 0
  }

  const deployQuiz = async (quiz, classId) => {
    if (!user?.uid) return false
    
    try {
      const quizData = {
        ...quiz,
        status: 'deployed',
        deployedTo: classId,
        deployedAt: serverTimestamp(),
        activated: true,
        ownerUid: user.uid,
        updatedAt: serverTimestamp()
      }
      
      if (quiz.id) {
        const ref = doc(db, 'users', user.uid, 'quizzes', quiz.id)
        await setDoc(ref, quizData, { merge: true })
      } else {
        const ref = doc(collection(db, 'users', user.uid, 'quizzes'))
        await setDoc(ref, quizData)
      }
      return true
    } catch (error) {
      console.error('Error deploying quiz to Firebase:', error)
      return false
    }
  }

  const archiveQuizFirebase = async (quizId) => {
    if (!user?.uid) return false
    try {
      const ref = doc(db, 'users', user.uid, 'quizzes', quizId)
      await setDoc(ref, {
        activated: false,
        deactivatedAt: serverTimestamp(), // Store when the quiz was deactivated
        // Keep deployedTo and deployedAt so the quiz remains visible in the teacher's quiz tab
        // deployedTo: null,  // Don't clear this - we want to keep the quiz visible
        // deployedAt: null,  // Don't clear this - we want to keep the quiz visible
        updatedAt: serverTimestamp()
      }, { merge: true })
      console.log('Quiz deactivated successfully:', quizId)
      return true
    } catch (error) {
      console.error('Error deactivating quiz in Firebase:', error)
      return false
    }
  }

  // Function to permanently archive a quiz (remove from teacher's view)
  const permanentlyArchiveQuiz = async (quizId) => {
    if (!user?.uid) return false
    try {
      const ref = doc(db, 'users', user.uid, 'quizzes', quizId)
      await setDoc(ref, {
        status: 'archived',
        activated: false,
        deployedTo: null,
        deployedAt: null,
        archivedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      }, { merge: true })
      console.log('Quiz permanently archived:', quizId)
      return true
    } catch (error) {
      console.error('Error permanently archiving quiz in Firebase:', error)
      return false
    }
  }

  // DISABLED MIGRATION: Preserve all quiz data to prevent disappearing quizzes (teacher-only)
  useEffect(() => {
    if (user?.role !== 'teacher') return
    // Only sanitize archived quizzes to ensure they're marked inactive
    setArchivedQuizzes(prev => prev.map(q => q.activated ? { ...q, activated: false } : q))
    
    // SAFETY: Don't auto-migrate deployed quizzes to archive - this was causing data loss
    console.log('[QuizContext] Migration disabled to preserve quiz visibility. Use manual archive functions.')
    
    // Optional: Log statistics for debugging
    const deployedCount = deployedQuizzes.length
    const archivedCount = archivedQuizzes.length
    const inactiveDeployed = deployedQuizzes.filter(q => !q.activated).length
    console.log(`[QuizContext] Quiz stats - Deployed: ${deployedCount} (${inactiveDeployed} inactive), Archived: ${archivedCount}`)
  }, [])

  // Get deployed quizzes for a specific class (only active quizzes)
  const getDeployedQuizzesForClass = (classId) => {
    const activeQuizzes = deployedQuizzes.filter(quiz => quiz.deployedTo === classId && quiz.activated)
    console.log('Debug - getDeployedQuizzesForClass:', { 
      classId, 
      totalQuizzes: deployedQuizzes.length, 
      activeQuizzes: activeQuizzes.length,
      allQuizzes: deployedQuizzes.map(q => ({ name: q.name, activated: q.activated, deployedTo: q.deployedTo, ownerUid: q.ownerUid }))
    })
    return activeQuizzes
  }

  // Get all deployed quizzes for a specific class (including deactivated ones - for teachers)
  const getAllDeployedQuizzesForClass = (classId) => {
    return deployedQuizzes.filter(quiz => quiz.deployedTo === classId)
  }

  // Get all ended quizzes for a class
  const getArchivedQuizzesForClass = (classId) => {
    return archivedQuizzes.filter(q => q.deployedTo === classId)
  }

  // Archive a quiz (mark end of lifecycle). Removes its active deployed entry but preserves attempts.
  const archiveQuiz = (quizId) => {
    setDeployedQuizzes(prev => {
      const target = prev.find(q => q.id === quizId)
      if (!target) return prev
      setArchivedQuizzes(aPrev => {
        if (aPrev.some(a => a.id === target.id)) return aPrev
        return [...aPrev, { ...target, activated: false, archivedAt: new Date().toISOString() }]
      })
      return prev.filter(q => q.id !== quizId)
    })
  }

  // Periodically process deployed quizzes to auto-archive expired or ended ones (teacher-only)
  useEffect(() => {
    if (user?.role !== 'teacher') return
    const processExpired = () => {
      setDeployedQuizzes(prev => {
        if (!prev.length) return prev
        const now = Date.now()
        const toArchive = []
        const remaining = []
        prev.forEach(q => {
          if (!q.deployedAt) {
            // If quiz is not activated anymore, archive it
            if (!q.activated) {
              toArchive.push(q)
            } else {
              remaining.push(q)
            }
            return
          }
            
          // Support hours or minutes (activationHours may be fractional from minutes input)
          const hours = Number(q.activationHours || 24)
          const expiryTime = new Date(q.deployedAt).getTime() + hours * 60 * 60 * 1000
          if (!!q.activated && now >= expiryTime) {
            toArchive.push(q)
          } else {
            remaining.push(q)
          }
        })
        if (toArchive.length) {
          // also update Firebase for each expired quiz
          toArchive.forEach(expired => {
            try { archiveQuizFirebase(expired.id) } catch {}
          })
          // Also mark corresponding saved quizzes as deactivated so UI buttons switch to Deploy
          setSavedQuizzes(prevSaved => {
            if (!prevSaved || !prevSaved.length) return prevSaved
            let changed = false
            const updatedSaved = prevSaved.map(sq => {
              const expired = toArchive.find(q => q.id === sq.id || (q.name === sq.name && q.ownerUid === sq.ownerUid))
              if (expired && sq.activated) {
                changed = true
                return { ...sq, activated: false, deployedAt: null, deployedTo: sq.deployedTo || null }
              }
              return sq
            })
            return changed ? updatedSaved : prevSaved
          })
          setArchivedQuizzes(prevArch => {
            const updatedArch = [...prevArch]
            toArchive.forEach(q => {
              if (!updatedArch.some(a => a.id === q.id)) {
                updatedArch.push({ ...q, activated: false, archivedAt: new Date().toISOString() })
              }
            })
            return updatedArch
          })
        }
        return remaining
      })
    }
    // Run immediately and then every minute
    processExpired()
    const interval = setInterval(processExpired, 60000)
    return () => clearInterval(interval)
  }, [user?.role])

  // Get all deployed quizzes for a student (across all their classes)
  const getStudentQuizzes = (studentEmail, classes) => {
    console.log('Debug - getStudentQuizzes called with:', { studentEmail, classes })
    const studentClasses = classes.filter(cls => 
      cls.students?.some(student => student.email === studentEmail)
    )
    console.log('Debug - Student classes found:', studentClasses)
    
    const quizzes = []
    studentClasses.forEach(cls => {
      const classQuizzes = getDeployedQuizzesForClass(cls.id)
      console.log(`Debug - Quizzes for class ${cls.name}:`, classQuizzes)
      quizzes.push(...classQuizzes.map(quiz => ({
        ...quiz,
        className: cls.name,
        classId: cls.id
      })))
    })
    
    console.log('Debug - Final quizzes for student:', quizzes)
    return quizzes
  }

  // Helper: normalize Firestore Timestamp/ISO/string into JS Date or null
  const toJSDate = (value) => {
    try {
      if (!value) return null
      if (typeof value?.toDate === 'function') return value.toDate()
      const d = new Date(value)
      return isNaN(d.getTime()) ? null : d
    } catch {
      return null
    }
  }

  // Check if a quiz is still active (not expired)
  const isQuizActive = (quiz) => {
    console.log('Debug - Checking if quiz is active:', { name: quiz.name, activated: quiz.activated, deployedAt: quiz.deployedAt })
    
    if (!quiz.activated || !quiz.deployedAt) {
      if (!quiz.activated) {
        console.log('Debug - Quiz is deactivated, hiding from student portal:', quiz.name)
      } else {
        console.log('Debug - Quiz has no deployment date, hiding from student portal:', quiz.name)
      }
      return false
    }
    
    const deployedAt = toJSDate(quiz.deployedAt)
    if (!deployedAt) return false
    const activationHours = quiz.activationHours || 24
    const expiryTime = new Date(deployedAt.getTime() + (activationHours * 60 * 60 * 1000))
    const now = new Date()
    
    const isActive = now < expiryTime
    if (isActive) {
      console.log('Debug - Quiz is active and visible to students:', quiz.name)
    } else {
      console.log('Debug - Quiz has expired, hiding from student portal:', quiz.name)
    }
    
    return isActive
  }

  // Get time remaining for a quiz
  const getTimeRemaining = (quiz) => {
    if (!quiz?.activated || !quiz?.deployedAt) return null
    
    const deployedAt = toJSDate(quiz.deployedAt)
    if (!deployedAt) return null
    const activationHours = quiz.activationHours || 24
    const expiryTime = new Date(deployedAt.getTime() + (activationHours * 60 * 60 * 1000))
    const now = new Date()
    
    if (now >= expiryTime) return 'expired'
    
    const remainingMs = expiryTime.getTime() - now.getTime()
    const remainingHours = Math.floor(remainingMs / (1000 * 60 * 60))
    const remainingMinutes = Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60))
    
    return `${remainingHours > 0 ? remainingHours + 'h ' : ''}${remainingMinutes}m`
  }

  // Get student attempts for a specific quiz
  const getStudentAttempts = (studentEmail, quizId) => {
    try {
      // Filter attempts from Firebase data
      const filtered = quizAttempts.filter(attempt => 
        attempt.studentEmail === studentEmail && 
        attempt.quizId === quizId
      )
      
      // Remove duplicates based on timestamp (keep the latest one)
      const uniqueAttempts = filtered.reduce((acc, current) => {
        const existing = acc.find(attempt => 
          Math.abs(new Date(attempt.timestamp).getTime() - new Date(current.timestamp).getTime()) < 1000
        )
        if (!existing) {
          acc.push(current)
        } else if (new Date(current.timestamp) > new Date(existing.timestamp)) {
          // Replace with newer attempt
          const index = acc.indexOf(existing)
          acc[index] = current
        }
        return acc
      }, [])
      
      console.log('getStudentAttempts debug:', {
        studentEmail,
        quizId,
        totalQuizAttempts: quizAttempts.length,
        filteredAttempts: filtered.length,
        uniqueAttempts: uniqueAttempts.length,
        duplicatesRemoved: filtered.length - uniqueAttempts.length,
        allAttempts: quizAttempts.map(a => ({ 
          id: a.id, 
          studentEmail: a.studentEmail, 
          quizId: a.quizId,
          timestamp: a.timestamp,
          ownerUid: a.ownerUid
        })),
        // Check for exact matches
        exactMatches: quizAttempts.filter(a => 
          a.studentEmail === studentEmail && a.quizId === quizId
        ).map(a => ({ id: a.id, timestamp: a.timestamp }))
      })
      
      return uniqueAttempts
    } catch (error) {
      console.error('Error in getStudentAttempts:', error)
      return []
    }
  }

  // Record a new attempt for a student
  const recordAttempt = async (studentEmail, quizId, score, passed, detail = null) => {
    try {
      if (!user?.uid) {
        console.error('No user UID available for recording attempt')
        return null
      }
      
      // Check for existing "started" attempt to update
      const existingAttempts = getStudentAttempts(studentEmail, quizId)
      const startedAttempt = existingAttempts.find(attempt => attempt.status === 'started')
      
      if (startedAttempt) {
        // Update the existing started attempt
        console.log('Updating existing started attempt:', {
          studentEmail,
          quizId,
          startedAttemptId: startedAttempt.id,
          score,
          passed
        })
        
        // Clean the detail object to remove undefined values
        let cleanDetail = null
        if (detail) {
          cleanDetail = {}
          Object.keys(detail).forEach(key => {
            const value = detail[key]
            if (value !== undefined) {
              cleanDetail[key] = value
            }
          })
        }
        
        const updatedAttempt = {
          ...startedAttempt,
          score: score || 0,
          passed: Boolean(passed),
          detail: cleanDetail,
          status: 'completed', // Mark as completed
          completedAt: new Date().toISOString()
        }
        
        // Find the quiz to get the owner UID
        const allQuizzes = [...deployedQuizzes, ...archivedQuizzes, ...savedQuizzes]
        const quiz = allQuizzes.find(q => q.id === quizId)
        const ownerUid = quiz?.ownerUid || user.uid
        
        // Update the attempt in Firebase
        const attemptRef = doc(db, 'users', ownerUid, 'quizAttempts', startedAttempt.id)
        await setDoc(attemptRef, updatedAttempt)
        
        console.log('Attempt updated successfully:', startedAttempt.id)
        return updatedAttempt
      }
      
      // Check for duplicate attempts (same student, quiz, and recent timestamp)
      const now = Date.now()
      const recentAttempt = existingAttempts.find(attempt => {
        const attemptTime = new Date(attempt.timestamp).getTime()
        return (now - attemptTime) < 5000 // Within 5 seconds
      })
      
      if (recentAttempt) {
        console.log('Duplicate attempt detected, skipping:', {
          studentEmail,
          quizId,
          recentAttemptId: recentAttempt.id,
          recentAttemptTime: recentAttempt.timestamp
        })
        return recentAttempt
      }
      
      // Clean the detail object to remove undefined values
      let cleanDetail = null
      if (detail) {
        cleanDetail = {}
        Object.keys(detail).forEach(key => {
          const value = detail[key]
          if (value !== undefined) {
            cleanDetail[key] = value
          }
        })
      }
      
      const newAttempt = {
        id: `attempt_${Date.now()}`,
        studentEmail: studentEmail || '',
        quizId: quizId || '',
        score: score || 0,
        passed: Boolean(passed),
        timestamp: new Date().toISOString(),
        detail: cleanDetail, // Use cleaned detail object
        ownerUid: user.uid // Store the teacher's UID who owns this quiz
      }
      
      console.log('recordAttempt debug:', {
        studentEmail,
        quizId,
        score,
        passed,
        newAttemptId: newAttempt.id,
        ownerUid: user.uid
      })
      
      // Find the quiz to get the owner UID
      const allQuizzes = [...deployedQuizzes, ...archivedQuizzes, ...savedQuizzes]
      const quiz = allQuizzes.find(q => q.id === quizId)
      const ownerUid = quiz?.ownerUid || user.uid
      
      console.log('recordAttempt: Quiz owner debug:', {
        quizId,
        quizName: quiz?.name,
        foundQuiz: !!quiz,
        quizOwnerUid: quiz?.ownerUid,
        currentUserUid: user.uid,
        finalOwnerUid: ownerUid
      })
      
      // Validate required fields before saving
      if (!newAttempt.studentEmail || !newAttempt.quizId) {
        console.error('Missing required fields for quiz attempt:', { studentEmail, quizId })
        return null
      }
      
      // Store attempt in Firebase under the quiz owner's collection
      const ref = doc(collection(db, 'users', ownerUid, 'quizAttempts'))
      await setDoc(ref, {
        ...newAttempt,
        ownerUid: ownerUid // Ensure ownerUid is set correctly
      })
      
      console.log('Quiz attempt recorded successfully:', newAttempt)
      return newAttempt
    } catch (error) {
      console.error('Error recording attempt to Firebase:', error)
      return null
    }
  }

  // Get all attempts for a quiz
  const getQuizAttempts = (quizId) => {
    try {
      // Filter attempts from Firebase data
      return quizAttempts.filter(attempt => attempt.quizId === quizId)
    } catch {
      return []
    }
  }

  // Update an existing attempt (e.g., adjusted score or manual grading)
  const updateAttempt = async (quizId, attemptId, updates) => {
    try {
      // Find the quiz owner to update the attempt in Firebase
      const quiz = [...deployedQuizzes, ...archivedQuizzes].find(q => q.id === quizId)
      if (!quiz) {
        console.error('Quiz not found for attempt update:', quizId)
        return false
      }
      
      const ownerUid = quiz.ownerUid || user?.uid
      if (!ownerUid) {
        console.error('No owner UID found for quiz:', quizId)
        return false
      }
      
      const attemptRef = doc(db, 'users', ownerUid, 'quizAttempts', attemptId)
      const updatedData = {
        ...updates,
        timestampEdited: serverTimestamp()
      }
      
      await setDoc(attemptRef, updatedData, { merge: true })
      console.log('Attempt updated in Firebase:', attemptId)
      return true
    } catch (e) {
      console.error('Error updating attempt in Firebase:', e)
      return false
    }
  }

  // Check if student can take quiz (has attempts remaining AND quiz is activated)
  const canStudentTakeQuiz = (studentEmail, quiz) => {
    // First check if quiz is activated
    if (!quiz.activated) {
      return false
    }
    
    const attempts = getStudentAttempts(studentEmail, quiz.id)
    const maxAttempts = quiz.maxAttempts || 1
    
    // Count only completed attempts (not "started" ones) as used attempts
    const completedAttempts = attempts.filter(attempt => attempt.status !== 'started')
    const usedAttempts = completedAttempts.length
    
    console.log('canStudentTakeQuiz debug:', {
      studentEmail,
      quizId: quiz.id,
      quizName: quiz.name,
      maxAttempts: quiz.maxAttempts,
      totalAttempts: attempts.length,
      completedAttempts: completedAttempts.length,
      usedAttempts,
      canTake: usedAttempts < maxAttempts,
      attempts: attempts.map(a => ({ id: a.id, timestamp: a.timestamp, status: a.status }))
    })
    
    return usedAttempts < maxAttempts
  }

  // Get remaining attempts for a student
  const getRemainingAttempts = (studentEmail, quiz) => {
    const attempts = getStudentAttempts(studentEmail, quiz.id)
    const maxAttempts = quiz.maxAttempts || 1
    // Count only completed attempts (not "started" ones) as used attempts
    const completedAttempts = attempts.filter(attempt => attempt.status !== 'started')
    return Math.max(0, maxAttempts - completedAttempts.length)
  }

  // Start a quiz attempt (decrement remaining attempts)
  const startQuizAttempt = async (studentEmail, quizId) => {
    try {
      if (!user?.uid) {
        console.error('No user UID available for starting quiz attempt')
        return false
      }
      
      // Check if student can still take the quiz
      const quiz = [...deployedQuizzes, ...archivedQuizzes, ...savedQuizzes].find(q => q.id === quizId)
      if (!quiz) {
        console.error('Quiz not found for starting attempt:', quizId)
        return false
      }
      
      if (!canStudentTakeQuiz(studentEmail, quiz)) {
        console.log('Student cannot take quiz - no attempts remaining:', {
          studentEmail,
          quizId,
          maxAttempts: quiz.maxAttempts,
          currentAttempts: getStudentAttempts(studentEmail, quizId).length
        })
        return false
      }
      
      // Find the quiz to get the owner UID first
      const allQuizzes = [...deployedQuizzes, ...archivedQuizzes, ...savedQuizzes]
      const quizOwner = allQuizzes.find(q => q.id === quizId)
      const ownerUid = quizOwner?.ownerUid || user.uid
      
      // Create a "started" attempt record (will be updated when submitted)
      const startedAttempt = {
        id: `started_${Date.now()}`,
        studentEmail: studentEmail || '',
        quizId: quizId || '',
        score: 0,
        passed: false,
        timestamp: new Date().toISOString(),
        status: 'started', // Mark as started, not completed
        detail: null,
        ownerUid: ownerUid // Use the teacher's UID, not the student's UID
      }
      
      console.log('startQuizAttempt debug:', {
        studentEmail,
        quizId,
        startedAttemptId: startedAttempt.id,
        ownerUid: ownerUid,
        quizOwner: quizOwner?.name || 'Unknown'
      })
      
      // Store the started attempt in Firebase
      const attemptRef = doc(db, 'users', ownerUid, 'quizAttempts', startedAttempt.id)
      await setDoc(attemptRef, startedAttempt)
      
      console.log('Quiz attempt started successfully:', startedAttempt.id)
      return true
    } catch (error) {
      console.error('Error starting quiz attempt:', error)
      return false
    }
  }

  // Legacy no-op kept for compatibility; Firestore deletion is implemented above
  // (intentionally not re-declared)

  // Helper function to compare quiz content for smart updates
  const compareQuizContent = (existing, newQuiz) => {
    // Compare questions content
    const questionsMatch = JSON.stringify(existing.questions) === JSON.stringify(newQuiz.questions)
    
    // Compare key settings
    const settingsMatch = 
      existing.timeMode === newQuiz.timeMode &&
      existing.totalTimeMinutes === newQuiz.totalTimeMinutes &&
      existing.perQuestionSeconds === newQuiz.perQuestionSeconds &&
      existing.passPercentage === newQuiz.passPercentage &&
      existing.maxAttempts === newQuiz.maxAttempts &&
      existing.allowSkip === newQuiz.allowSkip &&
      existing.allowGoBack === newQuiz.allowGoBack &&
      existing.questionOrder === newQuiz.questionOrder
    
    return questionsMatch && settingsMatch
  }

  // Quiz data is now managed by Firebase - no localStorage sync needed
  const syncDeployedQuizzes = () => {
    // This function is no longer needed as Firebase handles all quiz data
        return
      }
      
  // Safety net: whenever deployedQuizzes change, ensure only one active per class (teacher-only)
  useEffect(() => {
    if (user?.role !== 'teacher') return
    setDeployedQuizzes(prev => {
      if (!prev.length) return prev
      const byClass = {}
      prev.forEach(q => { (byClass[q.deployedTo] ||= []).push(q) })
      let mutated = false
      const toArchive = []
      Object.values(byClass).forEach(list => {
        const actives = list.filter(q => q.activated)
        if (actives.length > 1) {
          actives.sort((a,b)=> new Date(b.deployedAt).getTime() - new Date(a.deployedAt).getTime())
          const [latest, ...older] = actives
          older.forEach(o => toArchive.push(o))
        }
      })
      if (toArchive.length) {
        mutated = true
        setArchivedQuizzes(prevArch => {
          const arch = [...prevArch]
          toArchive.forEach(o => { if(!arch.some(a=>a.id===o.id)) arch.push({ ...o, activated:false, archivedAt:new Date().toISOString() }) })
          return arch
        })
        return prev.filter(q => !toArchive.some(o=>o.id===q.id))
      }
      return prev
    })
  }, [deployedQuizzes.length, user?.role])

  // Manual sync function for immediate updates (teacher-only)
  const forceSync = () => {
    if (user?.role !== 'teacher') return
    console.log('Debug - Force sync triggered')
    syncDeployedQuizzes()
  }

  // Quiz data is now managed by Firebase real-time listeners - no localStorage bridge needed
  
  // Security: Clean up sensitive data from localStorage on component mount
  useEffect(() => {
    // Remove sensitive quiz data from localStorage
    secureStorage.removeQuizData('classr:currentQuiz');
    secureStorage.removeQuizData('classr:savedQuizzes');
    secureStorage.removeQuizData('classr:deployedQuizzes');
    secureStorage.removeQuizData('classr:archivedQuizzes');
    
    // Log security cleanup
    console.log('Security: Removed sensitive quiz data from localStorage');
  }, []);

  // Direct method to mark quiz as deactivated (but keep for teacher view)
  const removeDeactivatedQuiz = (quizName, classId) => {
    console.log('Debug - removeDeactivatedQuiz (archive) called with:', quizName, 'from class:', classId)
    setDeployedQuizzes(prev => {
      const remaining = []
      let moved = []
      prev.forEach(q => {
        if (q.name === quizName && q.deployedTo === classId) {
          moved.push(q)
        } else {
          remaining.push(q)
        }
      })
      if (moved.length) {
        setArchivedQuizzes(prevArch => {
          const updated = [...prevArch]
            moved.forEach(q => {
              if (!updated.some(a => a.id === q.id)) {
                updated.push({ ...q, activated: false, archivedAt: new Date().toISOString() })
              }
            })
          return updated
        })
        console.log('Debug - Archived quizzes via deactivation:', moved.map(q => q.name))
      }
      return remaining
    })
  }

  const value = {
    // Data
    deployedQuizzes,
    archivedQuizzes,
    savedQuizzes,
    
    // Firebase operations
    saveQuiz,
    deleteQuiz,
    deleteQuizAttempts,
    deployQuiz,
    archiveQuiz: archiveQuizFirebase,
    permanentlyArchiveQuiz,
    
    // Query functions
    getDeployedQuizzesForClass,
    getAllDeployedQuizzesForClass,
    getArchivedQuizzesForClass,
    getStudentQuizzes,
    isQuizActive,
    getTimeRemaining,
    getStudentAttempts,
  getQuizAttempts,
    recordAttempt,
  updateAttempt,
    startQuizAttempt,
    canStudentTakeQuiz,
    getRemainingAttempts,
    hasActiveQuizForClass,
    
    // Legacy functions (for backward compatibility)
    syncDeployedQuizzes,
    forceSync,
    removeDeactivatedQuiz,
    deleteQuizLegacy: (quizId) => {
      try {
        // Remove from deployed
        setDeployedQuizzes(prev => prev.filter(q => q.id !== quizId))
        // Remove from archived
        setArchivedQuizzes(prev => prev.filter(q => q.id !== quizId))
        // Remove attempts
        deleteQuizAttempts(quizId)
        // Quiz data is now managed by Firebase - no localStorage cleanup needed
      } catch (e) {
        console.error('Error deleting quiz', e)
      }
    }
  }

  return (
    <QuizContext.Provider value={value}>
      {children}
    </QuizContext.Provider>
  )
}
