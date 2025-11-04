import React, { createContext, useContext, useState, useEffect } from 'react'
import { useAuth } from './AuthContext'
import { db } from '../services/firebase'
import { collection, doc, onSnapshot, setDoc, deleteDoc, serverTimestamp, getDocs, getDoc, query, where } from 'firebase/firestore'

const ClassDataContext = createContext()

export const useClassData = () => {
  const context = useContext(ClassDataContext)
  if (!context) {
    throw new Error('useClassData must be used within a ClassDataProvider')
  }
  return context
}

export const ClassDataProvider = ({ children }) => {
  const { user } = useAuth()
  const [classes, setClasses] = useState(() => ({
      ABM: [],
      STEM: [],
      HUMSS: [],
      GAS: []
  }))
  const [isConnected, setIsConnected] = useState(true)


  const [attendanceRecords, setAttendanceRecords] = useState(() => ({}))

  const [sessionReports, setSessionReports] = useState(() => ({}))

  // Goal redemptions per class { [classId]: { [goalId]: [{ studentId,name,email,badgesSpent,at }] } }
  const [goalRedemptions, setGoalRedemptions] = useState(() => ({}))

  // Active sessions state for live session tracking
  const [activeSessions, setActiveSessions] = useState(() => ({}))

  // Removed localStorage persistence; Firestore is source of truth
  // Sync classes from Firestore - for teachers: their own classes, for students: all classes
  useEffect(() => {
    if (!user?.uid) return
    
    // For students, we need to load classes from all teachers
    // For teachers, we load their own classes
    const isStudent = user.role === 'student'
    
    if (isStudent) {
      // For students, we need to listen to all teacher classes in real-time
      // We'll use a different approach: listen to all users, then set up individual class listeners
      const usersCollection = collection(db, 'users')
      const unsub = onSnapshot(usersCollection, 
        (snap) => {
          console.log('Firestore users updated:', snap.size, 'users')
          setIsConnected(true)
          
          // Set up individual class listeners for each teacher
          const teacherDocs = snap.docs.filter(doc => doc.data().role === 'teacher')
          
          // Clean up existing listeners
          const cleanupFunctions = []
          
          teacherDocs.forEach(userDoc => {
            const classesCollection = collection(db, 'users', userDoc.id, 'classes')
            const classUnsub = onSnapshot(classesCollection, (classesSnap) => {
              console.log(`Classes updated for teacher ${userDoc.id}:`, classesSnap.size, 'classes')
              
              // Update classes state with new data
              setClasses(prevClasses => {
                const newClasses = { ABM: [], STEM: [], HUMSS: [], GAS: [] }
                
                // Keep existing classes from other teachers
                Object.keys(prevClasses).forEach(strand => {
                  newClasses[strand] = prevClasses[strand].filter(cls => cls.ownerUid !== userDoc.id)
                })
                
                // Add updated classes from this teacher
                classesSnap.forEach(d => {
                  const data = d.data() || {}
                  const strand = data.strand || 'ABM'
                  newClasses[strand] = [
                    ...newClasses[strand],
                    {
                      id: data.id || d.id,
                      name: data.name || 'Untitled',
                      strand,
                      teacher: data.teacher || 'Teacher',
                      sessions: Array.isArray(data.sessions) ? data.sessions : [],
                      students: Array.isArray(data.students) ? data.students : [],
                      badges: Array.isArray(data.badges) ? data.badges : [],
                      goals: Array.isArray(data.goals) ? data.goals : [],
                      rewardLog: data.rewardLog || {},
                      goalRedemptions: data.goalRedemptions || {},
                      earnedBadges: data.earnedBadges || {},
                      ownerUid: userDoc.id // Store the teacher's UID for students to use
                    }
                  ]
                })
                
                console.log('Classes updated for students:', newClasses)
                return newClasses
              })
            }, (error) => {
              console.error(`Error listening to classes for teacher ${userDoc.id}:`, error)
            })
            
            cleanupFunctions.push(classUnsub)
          })
          
          // Store cleanup functions for later
          window._classListenersCleanup = cleanupFunctions
        }, 
        (error) => {
          console.error('Firestore users listener error:', error)
          setIsConnected(false)
          setTimeout(() => {
            console.log('Retrying Firestore connection...')
            setIsConnected(true)
          }, 5000)
        }
      )
      
      return () => {
        unsub()
        // Clean up all class listeners
        if (window._classListenersCleanup) {
          window._classListenersCleanup.forEach(cleanup => cleanup())
          window._classListenersCleanup = []
        }
      }
    } else {
      // For teachers, load only their own classes (original behavior)
      const base = collection(db, 'users', user.uid, 'classes')
      const unsub = onSnapshot(base, 
        (snap) => {
          console.log('Firestore classes updated:', snap.size, 'documents')
          setIsConnected(true)
          const initial = { ABM: [], STEM: [], HUMSS: [], GAS: [] }
          snap.forEach(d => {
            const data = d.data() || {}
            const strand = data.strand || 'ABM'
            // Normalize required fields for UI compatibility
            initial[strand] = [
              ...initial[strand],
              {
                id: data.id || d.id,
                name: data.name || 'Untitled',
                strand,
                teacher: data.teacher || 'Teacher',
                sessions: Array.isArray(data.sessions) ? data.sessions : [],
                students: Array.isArray(data.students) ? data.students : [],
                badges: Array.isArray(data.badges) ? data.badges : [],
                goals: Array.isArray(data.goals) ? data.goals : [],
                rewardLog: data.rewardLog || {},
                goalRedemptions: data.goalRedemptions || {},
                earnedBadges: data.earnedBadges || {}
              }
            ]
          })
          console.log('Classes updated for teachers:', initial)
          setClasses(initial)
        }, 
        (error) => {
          console.error('Firestore listener error:', error)
          setIsConnected(false)
          // Retry connection after a delay
          setTimeout(() => {
            console.log('Retrying Firestore connection...')
            setIsConnected(true)
          }, 5000)
        }
      )
      return () => unsub()
    }
  }, [user?.uid, user?.role])

  // Sync session reports per class so leaderboards and history stay updated
  useEffect(() => {
    if (!user?.uid) return
    const unsubs = []
    const allClasses = Object.values(classes).flat()
    
    allClasses.forEach(classData => {
      const classId = classData.id
      if (!classId) return
      
      // For students, use the teacher's UID (ownerUid), for teachers use their own UID
      const ownerUid = classData.ownerUid || user.uid
      const ref = collection(db, 'users', ownerUid, 'classes', String(classId), 'reports')
      console.log('Setting up session reports listener for class:', classId, 'ownerUid:', ownerUid, 'userRole:', user.role)
      const unsub = onSnapshot(ref, (snap) => {
        const list = snap.docs.map(d => ({ id: d.id, ...d.data() }))
        console.log('Session reports updated for class:', classId, 'count:', list.length)
        setSessionReports(prev => ({ ...prev, [classId]: list }))
      })
      unsubs.push(unsub)
    })
    return () => { unsubs.forEach(fn => fn()) }
  }, [user?.uid, classes])

  // Sync sessions per class and derive activeSessions
  useEffect(() => {
    if (!user?.uid) return
    const unsubs = []
    const allClasses = Object.values(classes).flat()
    
    allClasses.forEach(classData => {
      const classId = classData.id
      if (!classId) return
      
      // For students, use the teacher's UID (ownerUid), for teachers use their own UID
      const ownerUid = classData.ownerUid || user.uid
      const ref = collection(db, 'users', ownerUid, 'classes', String(classId), 'sessions')
      console.log('Setting up sessions listener for class:', classId, 'ownerUid:', ownerUid, 'userRole:', user.role)
      const unsub = onSnapshot(ref, (snap) => {
        let active = null
        snap.forEach(d => {
          const s = d.data() || {}
          if (s.status === 'active') active = { id: d.id, ...s }
        })
        console.log('Sessions updated for class:', classId, 'active session:', active ? 'YES' : 'NO')
        setActiveSessions(prev => {
          if (active) return { ...prev, [classId]: active }
          const updated = { ...prev }
          delete updated[classId]
          return updated
        })
      })
      unsubs.push(unsub)
    })
    return () => { unsubs.forEach(fn => fn()) }
  }, [user?.uid, classes])

  // Sync attendance for each active session and derive attendanceRecords
  useEffect(() => {
    if (!user?.uid) return
    const unsubs = []
    const allClasses = Object.values(classes).flat()
    
    Object.entries(activeSessions).forEach(([classId, sess]) => {
      if (!sess?.id) return
      
      // Find the class data to get the ownerUid
      const classData = allClasses.find(c => c.id === classId)
      if (!classData) return
      
      // For students, use the teacher's UID (ownerUid), for teachers use their own UID
      const ownerUid = classData.ownerUid || user.uid
      const ref = collection(db, 'users', ownerUid, 'classes', String(classId), 'sessions', String(sess.id), 'attendance')
      console.log('Setting up attendance listener for class:', classId, 'session:', sess.id, 'ownerUid:', ownerUid, 'userRole:', user.role)
      const unsub = onSnapshot(ref, (snap) => {
        const today = new Date().toISOString().split('T')[0]
        const recordKey = `${classId}-${today}`
        const next = { sessionId: sess.id, sessionActive: true }
        snap.forEach(d => {
          const data = d.data() || {}
          const studentId = d.id
          next[studentId] = {
            ...data,
            sessionId: sess.id,
            timestamp: new Date().toISOString()
          }
        })
        console.log('Attendance updated for class:', classId, 'session:', sess.id, 'students:', Object.keys(next).length - 2) // -2 for sessionId and sessionActive
        setAttendanceRecords(prev => ({
          ...prev,
          [recordKey]: {
            ...(prev[recordKey] || {}),
            ...next
          }
        }))
      })
      unsubs.push(unsub)
    })
    return () => { unsubs.forEach(fn => fn()) }
  }, [user?.uid, activeSessions, classes])

  // Removed localStorage mirrors for attendance/reports/sessions/goals

  // Class management functions
  const addClass = (classData) => {
    setClasses(prev => ({
      ...prev,
      [classData.strand]: [...prev[classData.strand], classData]
    }))
    // Persist to Firestore if signed in
    try {
      if (user?.uid) {
        const ref = doc(db, 'users', user.uid, 'classes', classData.id)
        const toSave = { ...classData, ownerUid: user.uid }
        void setDoc(ref, toSave, { merge: true })
      }
    } catch {}
  }

  const updateClass = (classId, updates) => {
    console.log('Updating class:', classId, 'with:', updates)
    setClasses(prev => {
      const newClasses = { ...prev }
      Object.keys(newClasses).forEach(strand => {
        newClasses[strand] = newClasses[strand].map(cls => 
          cls.id === classId ? { ...cls, ...updates } : cls
        )
      })
      return newClasses
    })
    // Persist to Firestore
    try {
      if (user?.uid) {
        const ref = doc(db, 'users', user.uid, 'classes', String(classId))
        const dataToSave = { ...updates, id: String(classId), ownerUid: user.uid }
        console.log('Saving to Firestore:', ref.path, dataToSave)
        setDoc(ref, dataToSave, { merge: true }).then(() => {
          console.log('Successfully saved to Firestore')
        }).catch((error) => {
          console.error('Failed to save to Firestore:', error)
        })
      }
    } catch (error) {
      console.error('Error in updateClass:', error)
    }
  }

  const deleteClass = async (classId) => {
    try {
      // Local state cleanup first for snappy UI
      setClasses(prev => {
        const newClasses = { ...prev }
        Object.keys(newClasses).forEach(strand => {
          newClasses[strand] = newClasses[strand].filter(cls => cls.id !== classId)
        })
        return newClasses
      })
      // Clear local caches related to this class
      setSessionReports(prev => { const u = { ...prev }; delete u[classId]; return u })
      setActiveSessions(prev => { const u = { ...prev }; delete u[classId]; return u })
      // Remove any attendance records keys for this class (by prefix match "<classId>-YYYY-MM-DD")
      setAttendanceRecords(prev => {
        const u = { ...prev }
        Object.keys(u).forEach(k => { if (String(k).startsWith(String(classId) + '-')) delete u[k] })
        return u
      })
      setGoalRedemptions(prev => { const u = { ...prev }; delete u[classId]; return u })

      if (!user?.uid) return true

      // 1) Delete reports subcollection
      try {
        const reportsRef = collection(db, 'users', user.uid, 'classes', String(classId), 'reports')
        const repSnap = await getDocs(reportsRef)
        await Promise.all(repSnap.docs.map(d => deleteDoc(d.ref)))
      } catch (e) {
        console.error('[deleteClass] reports delete error', e)
      }

      // 2) Delete sessions subcollection and nested attendance
      try {
        const sessionsRef = collection(db, 'users', user.uid, 'classes', String(classId), 'sessions')
        const sessSnap = await getDocs(sessionsRef)
        for (const d of sessSnap.docs) {
          const sid = d.id
          const attRef = collection(db, 'users', user.uid, 'classes', String(classId), 'sessions', String(sid), 'attendance')
          const attSnap = await getDocs(attRef)
          await Promise.all(attSnap.docs.map(x => deleteDoc(x.ref)))
          await deleteDoc(d.ref)
        }
      } catch (e) {
        console.error('[deleteClass] sessions delete error', e)
      }

      // 3) Delete quizzes deployed to this class for this teacher and their attempts
      try {
        const quizzesRef = collection(db, 'users', user.uid, 'quizzes')
        const qy = query(quizzesRef, where('deployedTo', '==', String(classId)))
        const qSnap = await getDocs(qy)
        for (const qDoc of qSnap.docs) {
          const quizId = qDoc.id
          // Delete attempts for this quiz owned by this teacher
          try {
            const attemptsRef = collection(db, 'users', user.uid, 'quizAttempts')
            const ay = query(attemptsRef, where('quizId', '==', quizId))
            const aSnap = await getDocs(ay)
            await Promise.all(aSnap.docs.map(a => deleteDoc(a.ref)))
          } catch (e) {
            console.error('[deleteClass] quiz attempts delete error', quizId, e)
          }
          // Delete the quiz itself
          try {
            await deleteDoc(qDoc.ref)
          } catch (e) {
            console.error('[deleteClass] quiz delete error', quizId, e)
          }
        }
      } catch (e) {
        console.error('[deleteClass] quizzes delete error', e)
      }

      // 4) Finally, delete the class document
      try {
        const classRef = doc(db, 'users', user.uid, 'classes', String(classId))
        await deleteDoc(classRef)
      } catch (e) {
        console.error('[deleteClass] class doc delete error', e)
      }

      return true
    } catch (e) {
      console.error('[deleteClass] error', e)
      return false
    }
  }


  // Attendance management functions
  const recordAttendance = (classId, studentId, status, points = 0) => {
    const recordKey = `${classId}-${new Date().toISOString().split('T')[0]}`
    setAttendanceRecords(prev => ({
      ...prev,
      [recordKey]: {
        ...prev[recordKey],
        [studentId]: { status, points, timestamp: new Date().toISOString() }
      }
    }))
  }

  // Add points to a student
  const addPoints = (classId, studentId, points) => {
    const recordKey = `${classId}-${new Date().toISOString().split('T')[0]}`
    setAttendanceRecords(prev => ({
      ...prev,
      [recordKey]: {
        ...prev[recordKey],
        [studentId]: {
          ...prev[recordKey]?.[studentId],
          points: (prev[recordKey]?.[studentId]?.points || 0) + points,
          timestamp: new Date().toISOString()
        }
      }
    }))
  }

  const getStudentAttendance = (studentId, classId) => {
    const recordKey = `${classId}-${new Date().toISOString().split('T')[0]}`
    return attendanceRecords[recordKey]?.[studentId] || { status: 'absent', points: 0 }
  }

  const getClassAttendance = (classId) => {
    const recordKey = `${classId}-${new Date().toISOString().split('T')[0]}`
    return attendanceRecords[recordKey] || {}
  }

  // Session reports management
  const addSessionReport = async (classId, reportData) => {
    setSessionReports(prev => ({
      ...prev,
      [classId]: [...(prev[classId] || []), reportData]
    }))
    // Persist session report to Firestore
    try {
      if (user?.uid) {
        const id = String(reportData.id || `report_${Date.now()}`)
        const ref = doc(db, 'users', user.uid, 'classes', String(classId), 'reports', id)
        const toSave = { ...reportData, id, createdAt: reportData.createdAt || new Date().toISOString(), updatedAt: serverTimestamp() }
        await setDoc(ref, toSave, { merge: true })
        console.log(`✅ Session report ${id} saved to Firestore for class ${classId}`)
      }
    } catch (error) {
      console.error('❌ Error saving session report to Firestore:', error)
    }
  }

  const getSessionReports = (classId) => {
    return sessionReports[classId] || []
  }

  const deleteSessionReport = (classId, reportId) => {
    // Backward-compatible: route to full deleteReport which also cleans Firestore and linked session
    void deleteReport(classId, reportId)
    setSessionReports(prev => ({
      ...prev,
      [classId]: (prev[classId] || []).filter(report => report.id !== reportId)
    }))
  }

  // Active session management
  const startSession = (classId, sessionData) => {
    const sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    const newSession = {
      id: sessionId,
      classId,
      startTime: new Date().toISOString(),
      date: new Date().toISOString().split('T')[0],
      status: 'active',
      ...sessionData
    }

    setActiveSessions(prev => ({
      ...prev,
      [classId]: newSession
    }))

    // Persist session start
    try {
      if (user?.uid) {
        const ref = doc(db, 'users', user.uid, 'classes', String(classId), 'sessions', String(sessionId))
        const toSave = { ...newSession, ownerUid: user.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }
        void setDoc(ref, toSave, { merge: true })
      }
    } catch {}

    // Auto-create attendance record for all students in the class
    const classData = Object.values(classes).flat().find(cls => cls.id === classId)
    if (classData?.students) {
      const today = new Date().toISOString().split('T')[0]
      const recordKey = `${classId}-${today}`
      
      setAttendanceRecords(prev => ({
        ...prev,
        [recordKey]: {
          ...prev[recordKey],
          sessionId,
          sessionActive: true,
          ...classData.students.reduce((acc, student) => ({
            ...acc,
            [student.id]: {
              ...prev[recordKey]?.[student.id],
              status: prev[recordKey]?.[student.id]?.status || 'absent',
              points: prev[recordKey]?.[student.id]?.points || 0,
              sessionId,
              timestamp: new Date().toISOString()
            }
          }), {})
        }
      }))
    }

    return sessionId
  }

  const endSession = (classId, currentReport = null) => {
    const session = activeSessions[classId]
    if (session) {
      // Get current attendance data to preserve in session report
      const today = new Date().toISOString().split('T')[0]
      const recordKey = `${classId}-${today}`
      const currentAttendanceData = attendanceRecords[recordKey] || {}

      // Update session with end time and preserve attendance data
      const endedSession = {
        ...session,
        endTime: new Date().toISOString(),
        status: 'ended',
        attendance: currentAttendanceData // Preserve all attendance data including Time In
      }

      // Do not push a raw session object into reports here.
      // The UI's end-session flow constructs a full report (with fileName, CSV, students)
      // and persists it via addSessionReport. Pushing this minimal object here
      // caused a blank report entry. So we only mark the session as ended below.

      // Mark attendance as no longer active
      setAttendanceRecords(prev => ({
        ...prev,
        [recordKey]: {
          ...prev[recordKey],
          sessionActive: false
        }
      }))

      // Remove from active sessions
      setActiveSessions(prev => {
        const updated = { ...prev }
        delete updated[classId]
        return updated
      })

      // Persist session end and final attendance snapshot
      try {
        if (user?.uid) {
          const ref = doc(db, 'users', user.uid, 'classes', String(classId), 'sessions', String(session.id))
          const toSave = { status: 'ended', endTime: new Date().toISOString(), updatedAt: serverTimestamp(), attendance: currentAttendanceData }
          void setDoc(ref, toSave, { merge: true })
        }
      } catch {}

      // After session ends, evaluate all students for badge eligibility
      try {
        const classData = Object.values(classes).flat().find(cls => cls.id === classId)
        if (classData?.students) {
          console.log('[endSession] Starting badge evaluation for all students', { 
            classId, 
            studentCount: classData.students.length,
            hasCurrentReport: !!currentReport 
          })
          // Fire-and-forget badge evaluation for each student
          classData.students.forEach(student => {
            (async () => {
              try {
                await syncStudentPointsAndBadges(classId, student.id, currentReport)
              } catch (e) {
                console.error('Badge evaluation error for student', student.id, e)
              }
            })()
          })
        }
      } catch (e) {
        console.error('Error during post-session badge evaluation', e)
      }
    }
  }

  // Teacher-only: delete a session and its attendance from Firestore
  const deleteSession = async (classId, sessionId) => {
    try {
      if (!user?.uid) return false
      // Debug logs
      try { console.log('[deleteSession] start', { classId, sessionId, uid: user.uid }) } catch {}
      // Fetch session to capture its start time for matching reports
      const sessRef = doc(db, 'users', user.uid, 'classes', String(classId), 'sessions', String(sessionId))
      const sessSnap = await getDoc(sessRef)
      const sessData = sessSnap.exists() ? (sessSnap.data() || {}) : {}
      const sessionStart = sessData.startTime || null
      // Remove per-student attendance docs under this session in Firestore
      const attRef = collection(db, 'users', user.uid, 'classes', String(classId), 'sessions', String(sessionId), 'attendance')
      const attSnap = await getDocs(attRef)
      await Promise.all(attSnap.docs.map(d => deleteDoc(d.ref)))
      try { console.log('[deleteSession] attendance deleted', attSnap.size) } catch {}
      // Remove any session reports that correspond to this session's start time
      try {
        const repRef = collection(db, 'users', user.uid, 'classes', String(classId), 'reports')
        const repSnap = await getDocs(repRef)
        const toDelete = repSnap.docs.filter(d => {
          const rd = d.data() || {}
          return sessionStart && rd.startedAt === sessionStart
        })
        await Promise.all(toDelete.map(d => deleteDoc(d.ref)))
        try { console.log('[deleteSession] reports deleted', toDelete.length) } catch {}
        // Update local reports cache
        if (sessionStart) {
          setSessionReports(prev => ({
            ...prev,
            [classId]: (prev[classId] || []).filter(r => r.startedAt !== sessionStart)
          }))
        }
      } catch {}
      // Remove the session doc in Firestore
      if (sessSnap.exists()) {
        await deleteDoc(sessRef)
        try { console.log('[deleteSession] session doc deleted') } catch {}
      } else {
        // If a session doc with this ID doesn't exist, it might be a report ID; delete report with same ID
        try {
          const reportRef = doc(db, 'users', user.uid, 'classes', String(classId), 'reports', String(sessionId))
          const reportSnap = await getDoc(reportRef)
          if (reportSnap.exists()) {
            await deleteDoc(reportRef)
            try { console.log('[deleteSession] fallback report doc deleted by ID') } catch {}
            setSessionReports(prev => ({
              ...prev,
              [classId]: (prev[classId] || []).filter(r => String(r.id) !== String(sessionId))
            }))
          }
        } catch {}
      }

      // Clear local active session if it matches
      setActiveSessions(prev => {
        const current = prev[classId]
        if (current?.id === sessionId) {
          const updated = { ...prev }
          delete updated[classId]
          return updated
        }
        return prev
      })

      // Also clear today's attendance session flags so UI doesn't resurrect it on refresh
      const today = new Date().toISOString().split('T')[0]
      const recordKey = `${classId}-${today}`
      setAttendanceRecords(prev => {
        const current = prev[recordKey]
        if (!current) return prev
        const nextRecord = { ...current, sessionActive: false }
        // For each student attendance today, remove sessionId and zero out
        Object.keys(nextRecord).forEach(key => {
          if (key !== 'sessionActive' && key !== 'sessionId') {
            const rec = nextRecord[key]
            if (rec && typeof rec === 'object') {
              delete rec.sessionId
              rec.points = 0
              rec.status = 'absent'
            }
          }
        })
        delete nextRecord.sessionId
        return { ...prev, [recordKey]: nextRecord }
      })
      try { console.log('[deleteSession] local cleared and done') } catch {}
      return true
    } catch (e) {
      try { console.error('[deleteSession] error', e) } catch {}
      return false
    }
  }

  // Explicitly delete a session report by ID
  const deleteReport = async (classId, reportId) => {
    try {
      if (!user?.uid || user?.role !== 'teacher') return false
      const ref = doc(db, 'users', user.uid, 'classes', String(classId), 'reports', String(reportId))
      // Read report to find startedAt before delete
      const reportSnap = await getDoc(ref)
      const reportData = reportSnap.exists() ? (reportSnap.data() || {}) : {}
      const startedAt = reportData.startedAt || reportData.startTime || null
      await deleteDoc(ref)
      setSessionReports(prev => ({
        ...prev,
        [classId]: (prev[classId] || []).filter(r => String(r.id) !== String(reportId))
      }))
      // Find and delete any session whose startTime matches this report's startedAt
      try {
        if (startedAt) {
          const sessColl = collection(db, 'users', user.uid, 'classes', String(classId), 'sessions')
          const sessSnap = await getDocs(sessColl)
          const matches = sessSnap.docs.filter(d => {
            const s = d.data() || {}
            return s.startTime === startedAt
          })
          for (const d of matches) {
            const sid = d.id
            // Delete attendance subcollection
            const attRef = collection(db, 'users', user.uid, 'classes', String(classId), 'sessions', String(sid), 'attendance')
            const attSnap = await getDocs(attRef)
            await Promise.all(attSnap.docs.map(x => deleteDoc(x.ref)))
            await deleteDoc(d.ref)
            // Clear local state
            setActiveSessions(prev => {
              const current = prev[classId]
              if (current?.id === sid) {
                const updated = { ...prev }
                delete updated[classId]
                return updated
              }
              return prev
            })
            const today = new Date().toISOString().split('T')[0]
            const recordKey = `${classId}-${today}`
            setAttendanceRecords(prev => {
              const current = prev[recordKey]
              if (!current) return prev
              const next = { ...current, sessionActive: false }
              Object.keys(next).forEach(key => {
                if (key !== 'sessionActive' && key !== 'sessionId') {
                  const rec = next[key]
                  if (rec && typeof rec === 'object') {
                    delete rec.sessionId
                    rec.points = 0
                    rec.status = 'absent'
                  }
                }
              })
              delete next.sessionId
              return { ...prev, [recordKey]: next }
            })
          }
        }
      } catch {}
      return true
    } catch {
      return false
    }
  }

  // List sessions for a class (debug)
  const listSessions = async (classId) => {
    try {
      if (!user?.uid) return []
      const ref = collection(db, 'users', user.uid, 'classes', String(classId), 'sessions')
      const snap = await getDocs(ref)
      const out = snap.docs.map(d => ({ id: d.id, ...(d.data() || {}) }))
      try { console.log('[listSessions]', out) } catch {}
      return out
    } catch {
      return []
    }
  }

  // Purge all sessions for a class (debug)
  const purgeSessions = async (classId) => {
    try {
      if (!user?.uid) return false
      const ref = collection(db, 'users', user.uid, 'classes', String(classId), 'sessions')
      const snap = await getDocs(ref)
      for (const d of snap.docs) {
        const sid = d.id
        // delete attendance subcollection
        const attRef = collection(db, 'users', user.uid, 'classes', String(classId), 'sessions', sid, 'attendance')
        const attSnap = await getDocs(attRef)
        await Promise.all(attSnap.docs.map(x => deleteDoc(x.ref)))
        await deleteDoc(d.ref)
      }
      // Clear local
      setActiveSessions(prev => { const u = { ...prev }; delete u[classId]; return u })
      const today = new Date().toISOString().split('T')[0]
      const recordKey = `${classId}-${today}`
      setAttendanceRecords(prev => { const u = { ...prev }; delete u[recordKey]; return u })
      try { console.log('[purgeSessions] done', classId, snap.size) } catch {}
      return true
    } catch {
      return false
    }
  }

  // Expose debug hooks in dev for quick console actions
  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && import.meta?.env?.DEV) {
        window.__classr = Object.assign({}, window.__classr || {}, {
          deleteSession,
          deleteReport,
          listSessions,
          purgeSessions
        })
      }
    } catch {}
  }, [deleteSession])

  const getActiveSession = (classId) => {
    return activeSessions[classId] || null
  }

  const isClassActive = (classId) => {
    return !!activeSessions[classId]
  }

  const updateSessionAttendance = (classId, studentId, updates) => {
    const today = new Date().toISOString().split('T')[0]
    const recordKey = `${classId}-${today}`
    
    setAttendanceRecords(prev => ({
      ...prev,
      [recordKey]: {
        ...prev[recordKey],
        [studentId]: {
          ...prev[recordKey]?.[studentId],
          ...updates,
          timestamp: new Date().toISOString()
        }
      }
    }))

    // Persist per-student attendance if session active
    try {
      const sess = activeSessions[classId]
      if (user?.uid && sess?.id) {
        const ref = doc(db, 'users', user.uid, 'classes', String(classId), 'sessions', String(sess.id), 'attendance', String(studentId))
        const toSave = { ...updates, studentId: String(studentId), classId: String(classId), sessionId: String(sess.id), timestamp: serverTimestamp() }
        void setDoc(ref, toSave, { merge: true })
        // Note: Badge evaluation is deferred to endSession, not done during live updates
      }
    } catch {}
  }

  // When a student's points change, persist their total points to the class document and auto-award point-based badges
  const syncStudentPointsAndBadges = async (classId, studentId, currentReport = null) => {
    try {
      // Find class and student
      const classData = Object.values(classes).flat().find(cls => cls.id === classId)
      if (!classData) return
      const student = classData.students?.find(s => String(s.id) === String(studentId))
      if (!student) return
      const studentEmail = student.email || studentEmail

      // Compute total points using local helpers (attendance + reports)
      const totalPoints = getStudentClassPoints(studentEmail, classId) || 0

      // Persist totalPoints into class document's students array
      try {
        const updatedStudents = (classData.students || []).map(s => s.id === student.id ? { ...s, totalPoints } : s)
        // Use updateClass which persists to Firestore and updates local state
        await updateClass(classId, { students: updatedStudents })
      } catch (e) {
        console.error('Failed to persist student totalPoints', e)
      }

      // Evaluate active badges with points requirement (custom badges)
      const badges = classData.badges || []
      const pointBadges = badges.filter(b => b && (Number(b.points) || 0) > 0 && (b.active === true || b.isActive === true))
      for (const badge of pointBadges) {
        try {
          const required = Number(badge.points) || 0
          if (totalPoints >= required) {
            // Check Firestore if already earned
            const earned = getEarnedBadges(classId, studentEmail) || []
            const already = earned.some(e => e.badgeId === badge.id)
            if (!already) {
              await markBadgeAsEarned(classId, badge.id, studentEmail)
            }
          }
        } catch (e) {
          console.error('Error evaluating badge', badge, e)
        }
      }

      // Evaluate predefined badges (condition-based)
      const predefinedBadges = badges.filter(b => b && !b.points && (b.active === true || b.isActive === true))
      
      // Get all reports INCLUDING the current one being saved
      const existingReports = getSessionReports(classId)
      const allReports = currentReport ? [...existingReports, currentReport] : existingReports
      
      const attendanceRows = allReports.map(r => {
        const snap = (r.students || []).find(s => String(s.id) === String(studentId))
        return { 
          startedAt: r.startedAt ? new Date(r.startedAt) : null, 
          status: (snap?.status || '').toString().toLowerCase(), 
          checkInTime: snap?.checkInTime ? new Date(snap.checkInTime) : null 
        }
      }).filter(x => x.startedAt)

      console.log('[Badge Eval] Predefined badges evaluation:', {
        classId,
        studentId,
        studentEmail,
        predefinedBadgesCount: predefinedBadges.length,
        existingReportsCount: existingReports.length,
        currentReportIncluded: !!currentReport,
        totalReportsCount: allReports.length,
        attendanceRowsCount: attendanceRows.length,
        attendanceStatuses: attendanceRows.map(r => r.status)
      })

      for (const badge of predefinedBadges) {
        try {
          let shouldEarn = false
          
          // Early Bird: on time in at least one session
          if (badge.id === 'early-bird') {
            shouldEarn = attendanceRows.some(r => {
              const status = r.status.toLowerCase()
              const isOnTime = status === 'present' || 
                     status === 'present / on time' || 
                     status === 'on time' || 
                     (status.includes('present') && !status.includes('late'))
              console.log('[Early Bird] Checking row:', { status, isOnTime })
              return isOnTime
            })
            console.log('[Early Bird] Should earn?', shouldEarn)
          }
          
          // Perfect Attendance: 5 sessions in a week
          if (badge.id === 'perfect-attendance') {
            const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
            const lastWeek = attendanceRows.filter(r => r.startedAt >= weekAgo && r.status !== 'absent')
            shouldEarn = lastWeek.length >= 5
            console.log('[Perfect Attendance] Should earn?', shouldEarn, 'Sessions in last week:', lastWeek.length)
          }
          
          if (shouldEarn) {
            const earned = getEarnedBadges(classId, studentEmail) || []
            const already = earned.some(e => e.badgeId === badge.id)
            console.log('[Badge Eval] Badge should be earned:', {
              badgeId: badge.id,
              badgeTitle: badge.title,
              alreadyEarned: already,
              studentEmail
            })
            if (!already) {
              console.log('[Badge Eval] Awarding badge:', badge.id, 'to', studentEmail)
              await markBadgeAsEarned(classId, badge.id, studentEmail)
              console.log('[Badge Eval] Badge awarded successfully!')
            }
          }
        } catch (e) {
          console.error('Error evaluating predefined badge', badge, e)
        }
      }
    } catch (e) {
      console.error('syncStudentPointsAndBadges outer error', e)
    }
  }

  // Get student's enrolled classes
  const getStudentClasses = (studentEmail) => {
    const allClasses = Object.values(classes).flat()
    const enrolledClasses = allClasses.filter(cls => 
      cls.students?.some(student => student.email === studentEmail)
    )
    console.log('getStudentClasses:', { studentEmail, totalClasses: allClasses.length, enrolledClasses: enrolledClasses.length, enrolledClassNames: enrolledClasses.map(c => c.name) })
    return enrolledClasses
  }

  // Get student's total points across all classes
  const getStudentTotalPoints = (studentEmail) => {
    const studentClasses = getStudentClasses(studentEmail)
    let totalPoints = 0

    // Points from current attendance
    studentClasses.forEach(cls => {
      const student = cls.students?.find(s => s.email === studentEmail)
      if (student) {
        // Only count current attendance points when a session is actively running for this class
        const live = !!activeSessions[cls.id]
        if (live) {
        const attendance = getStudentAttendance(student.id, cls.id)
        totalPoints += attendance.points || 0
        }
      }
    })

    // Points from session reports
    studentClasses.forEach(cls => {
      const student = cls.students?.find(s => s.email === studentEmail)
      if (student) {
        const reports = getSessionReports(cls.id)
        reports.forEach(report => {
          const studentRecord = report.students?.find(s => s.id === student.id)
          if (studentRecord) {
            totalPoints += studentRecord.points || 0
          }
        })
      }
    })

    return totalPoints
  }

  // Get student's points for a specific class
  const getStudentClassPoints = (studentEmail, classId) => {
    const classData = Object.values(classes).flat().find(cls => cls.id === classId)
    if (!classData) return 0

    const student = classData.students?.find(s => s.email === studentEmail)
    if (!student) return 0

    let points = 0

    // Points from current attendance (only if a session is actively running)
    const live = !!activeSessions[classId]
    if (live) {
    const attendance = getStudentAttendance(student.id, classId)
    points += attendance.points || 0
    }

    // Points from session reports
    const reports = getSessionReports(classId)
    reports.forEach(report => {
      const studentRecord = report.students?.find(s => s.id === student.id)
      if (studentRecord) {
        points += studentRecord.points || 0
      }
    })

    return points
  }

  // Get global leaderboard
  const getGlobalLeaderboard = () => {
    const allStudents = Object.values(classes).flat().reduce((acc, cls) => {
      if (cls.students) {
        cls.students.forEach(student => {
          if (!acc.find(s => s.email === student.email)) {
            acc.push(student)
          }
        })
      }
      return acc
    }, [])

    return allStudents.map(student => {
      const totalPoints = getStudentTotalPoints(student.email)
      return {
        ...student,
        totalPoints,
        attendanceRate: 0 // TODO: Calculate attendance rate
      }
    }).sort((a, b) => b.totalPoints - a.totalPoints)
  }

  // Goal redemption APIs - now persisted to Firestore
  const redeemGoal = async (classId, goalId, student, badgesSpent = 0, redeemedBadgeIds = []) => {
    console.log('[redeemGoal] Called with:', { classId, goalId, student, badgesSpent, redeemedBadgeIds })
    if (!classId || !goalId || !student) {
      console.log('[redeemGoal] Missing params, returning')
      return { success: false, error: 'Missing required parameters' }
    }
    
    // Persist to Firestore in the class document
    try {
      const classData = Object.values(classes).flat().find(cls => cls.id === classId)
      const ownerUid = classData?.ownerUid || user?.uid
      console.log('[redeemGoal] Found ownerUid:', ownerUid)
      if (ownerUid) {
        const ref = doc(db, 'users', ownerUid, 'classes', String(classId))
        const classDoc = await getDoc(ref)
        const currentRedemptions = classDoc.data()?.goalRedemptions || {}
        const currentGoalRedemptions = currentRedemptions[goalId] || []
        console.log('[redeemGoal] Current redemptions for goal:', currentGoalRedemptions)
        
        // Check if this student already redeemed this goal
        const alreadyRedeemed = currentGoalRedemptions.find(r => r.email === student.email)
        if (alreadyRedeemed) {
          console.log('[redeemGoal] Student already redeemed this goal:', alreadyRedeemed)
          return { success: false, error: 'Goal already redeemed by this student' }
        }
        
        const entry = {
          studentId: student.id || student.email || String(Date.now()),
          name: student.name || student.username || student.email || 'Student',
          email: student.email || '',
          badgesSpent: Number(badgesSpent) || 0,
          badgeIds: redeemedBadgeIds, // Store the specific badge IDs used
          at: new Date().toISOString(),
        }
        
        console.log('[redeemGoal] Entry to save:', entry)
        
        const updatedGoalRedemptions = { ...currentRedemptions, [goalId]: [...currentGoalRedemptions, entry] }
        console.log('[redeemGoal] Saving to Firestore:', { path: ref.path, updatedGoalRedemptions })
        await setDoc(ref, { goalRedemptions: updatedGoalRedemptions }, { merge: true })
        console.log('[redeemGoal] Goal redemption saved to Firestore successfully!')
        return { success: true }
      }
    } catch (error) {
      console.error('[redeemGoal] Failed to save goal redemption to Firestore:', error)
      return { success: false, error: error.message }
    }
    return { success: false, error: 'No owner UID found' }
  }

  const getGoalRedemptions = (classId, goalId) => {
    if (!classId) return {}
    // Try to get from class data first (Firestore), fallback to state
    const classData = Object.values(classes).flat().find(cls => cls.id === classId)
    const firestoreRedemptions = classData?.goalRedemptions || {}
    if (goalId) return firestoreRedemptions[goalId] || []
    return firestoreRedemptions
  }

  // Badges: persist and retrieve earned badges
  const markBadgeAsEarned = async (classId, badgeId, studentEmail) => {
    console.log('[markBadgeAsEarned] Called with:', { classId, badgeId, studentEmail })
    if (!classId || !badgeId || !studentEmail) {
      console.log('[markBadgeAsEarned] Missing required params, returning')
      return
    }
    try {
      const classData = Object.values(classes).flat().find(cls => cls.id === classId)
      const ownerUid = classData?.ownerUid || user?.uid
      console.log('[markBadgeAsEarned] Found ownerUid:', ownerUid)
      if (!ownerUid) {
        console.log('[markBadgeAsEarned] No ownerUid, returning')
        return
      }
      const ref = doc(db, 'users', ownerUid, 'classes', String(classId))
      const classDoc = await getDoc(ref)
      const currentEarnedBadges = classDoc.data()?.earnedBadges || {}
      const studentEarnedBadges = currentEarnedBadges[studentEmail] || []
      console.log('[markBadgeAsEarned] Current earned badges for student:', studentEarnedBadges)
      if (studentEarnedBadges.some(b => b.badgeId === badgeId)) {
        console.log('[markBadgeAsEarned] Badge already earned, returning')
        return
      }
      const newEntry = { badgeId, earnedAt: new Date().toISOString(), redeemed: false }
      const updated = { ...currentEarnedBadges, [studentEmail]: [...studentEarnedBadges, newEntry] }
      console.log('[markBadgeAsEarned] Saving to Firestore:', { path: ref.path, newEntry })
      await setDoc(ref, { earnedBadges: updated }, { merge: true })
      console.log('[markBadgeAsEarned] Successfully saved badge to Firestore!')
    } catch (e) {
      console.error('markBadgeAsEarned failed', e)
    }
  }

  const getEarnedBadges = (classId, studentEmail) => {
    if (!classId || !studentEmail) return []
    const classData = Object.values(classes).flat().find(cls => cls.id === classId)
    const earnedBadges = classData?.earnedBadges || {}
    return earnedBadges[studentEmail] || []
  }

  const markBadgeAsRedeemed = async (classId, badgeId, studentEmail) => {
    console.log('[markBadgeAsRedeemed] Called with:', { classId, badgeId, studentEmail })
    if (!classId || !badgeId || !studentEmail) {
      console.log('[markBadgeAsRedeemed] Missing params, returning')
      return
    }
    try {
      const classData = Object.values(classes).flat().find(cls => cls.id === classId)
      const ownerUid = classData?.ownerUid || user?.uid
      console.log('[markBadgeAsRedeemed] Found ownerUid:', ownerUid)
      if (!ownerUid) {
        console.log('[markBadgeAsRedeemed] No ownerUid, returning')
        return
      }
      const ref = doc(db, 'users', ownerUid, 'classes', String(classId))
      const classDoc = await getDoc(ref)
      const currentEarnedBadges = classDoc.data()?.earnedBadges || {}
      const studentEarnedBadges = currentEarnedBadges[studentEmail] || []
      console.log('[markBadgeAsRedeemed] Current earned badges for student:', studentEarnedBadges)
      const updatedStudent = studentEarnedBadges.map(b => b.badgeId === badgeId ? { ...b, redeemed: true } : b)
      const updated = { ...currentEarnedBadges, [studentEmail]: updatedStudent }
      console.log('[markBadgeAsRedeemed] Saving updated badges to Firestore:', { path: ref.path, updatedStudent })
      await setDoc(ref, { earnedBadges: updated }, { merge: true })
      console.log('[markBadgeAsRedeemed] Successfully marked badge as redeemed in Firestore!')
    } catch (e) {
      console.error('[markBadgeAsRedeemed] Failed:', e)
    }
  }


  // Get class leaderboard
  const getClassLeaderboard = (classId) => {
    const classData = Object.values(classes).flat().find(cls => cls.id === classId)
    if (!classData?.students) return []

    return classData.students.map(student => {
      // Calculate points for this student in this class
      let totalPoints = 0
      
        // Points from current attendance (only if a session is actively running)
        const live = !!activeSessions[classId]
        if (live) {
      const attendance = getStudentAttendance(student.id, classId)
      totalPoints += attendance.points || 0
        }
      
      // Points from session reports
      const reports = getSessionReports(classId)
      reports.forEach(report => {
        const studentRecord = report.students?.find(s => s.id === student.id)
        if (studentRecord) {
          totalPoints += studentRecord.points || 0
        }
      })
      
      const snapshot = {
        ...student,
        totalPoints,
        attendanceRate: 0 // TODO: Calculate attendance rate
      }
      // Evaluate point-based badges opportunistically when computing leaderboard (keeps teacher view in sync)
      try {
        const badges = classData.badges || []
        const pointBadges = badges.filter(b => b && (Number(b.points) || 0) > 0 && (b.active === true || b.isActive === true))
        if (pointBadges.length && student.email) {
          pointBadges.forEach(b => {
            if (totalPoints >= (Number(b.points) || 0)) {
              const earned = getEarnedBadges(classId, student.email) || []
              const already = earned.some(e => e.badgeId === b.id)
              if (!already) {
                // Fire-and-forget; no await to avoid blocking leaderboard calc
                markBadgeAsEarned(classId, b.id, student.email)
              }
            }
          })
        }
      } catch {}
      return snapshot
    }).sort((a, b) => {
      // Primary sort: by total points (descending)
      if (b.totalPoints !== a.totalPoints) {
        return b.totalPoints - a.totalPoints
      }
      // Secondary sort: by attendance rate (descending)
      if (b.attendanceRate !== a.attendanceRate) {
        return b.attendanceRate - a.attendanceRate
      }
      // Tertiary sort: by surname (ascending - A to Z)
      const getSurname = (student) => {
        if (student.last_name) return student.last_name.toLowerCase()
        const nameParts = student.name?.trim().split(' ') || []
        return nameParts.length > 1 ? nameParts[nameParts.length - 1].toLowerCase() : ''
      }
      const surnameA = getSurname(a)
      const surnameB = getSurname(b)
      return surnameA.localeCompare(surnameB)
    })
  }


  const value = {
    // Data
    classes,
    attendanceRecords,
    sessionReports,
    activeSessions,
    isConnected,
    
    // Class functions
    addClass,
    updateClass,
    deleteClass,
    
    // Attendance functions
    recordAttendance,
    addPoints,
    getStudentAttendance,
    getClassAttendance,
    
    // Session reports
    addSessionReport,
    getSessionReports,
    deleteSessionReport,

    // Active session functions
    startSession,
    endSession,
    getActiveSession,
    isClassActive,
    updateSessionAttendance,
    deleteSession,
    deleteReport,
    
    // Student portal functions
    getStudentClasses,
    getStudentTotalPoints,
    getStudentClassPoints,
    getClassLeaderboard,
    getGlobalLeaderboard,

    // Goals
    redeemGoal,
  getGoalRedemptions,

  // Badges
  markBadgeAsEarned,
  getEarnedBadges,
  markBadgeAsRedeemed
  }

  return (
    <ClassDataContext.Provider value={value}>
      {children}
    </ClassDataContext.Provider>
  )
}
