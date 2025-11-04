// Utility: Format string to Title Case, trim, and normalize spaces
function formatTitleCase(str) {
  if (!str) return '';
  return str
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, c => c.toUpperCase());
}

// Utility: Get display name - first name if more than 3 letters, otherwise full name
function getDisplayName(student) {
  if (!student) return '';
  
  // Use separate name fields if available
  if (student.first_name) {
    return student.first_name.length > 3 ? student.first_name : student.name || '';
  }
  
  // Fallback to parsing the full name
  const firstName = student.name?.split(' ')[0] || '';
  return firstName.length > 3 ? firstName : student.name || '';
}

// Utility: Format name for rankings as "Last Name, First Name Middle Name."
function formatRankingName(student) {
  if (!student) return '';
  
  // Use separate name fields if available
  if (student.first_name && student.last_name) {
    const middleName = student.middle_name ? student.middle_name : '';
    return `${student.last_name}, ${student.first_name} ${middleName}`.trim();
  }
  
  // Fallback to parsing the full name
  const nameParts = student.name?.trim().split(' ') || [];
  if (nameParts.length >= 2) {
    const surname = nameParts[nameParts.length - 1];
    const firstName = nameParts[0];
    const middleNames = nameParts.length > 2 ? nameParts.slice(1, -1).join(' ') : '';
    return `${surname}, ${firstName} ${middleNames}`.trim();
  }
  return student.name || '';
}

// Utility: Format name for leaderboard and quizzes as "Last Name, First Name Middle Initial."
function formatLeaderboardName(student) {
  if (!student) return '';
  
  // Use separate name fields if available
  if (student.first_name && student.last_name) {
    let middleDisplay = '';
    if (student.middle_name) {
      const middleParts = student.middle_name.split(' ');
      // All middle names as initials
      middleDisplay = middleParts.map(name => name[0] + '.').join(' ');
    }
    return `${student.last_name}, ${student.first_name} ${middleDisplay}`.trim();
  }
  
  // Fallback to parsing the full name
  const nameParts = student.name?.trim().split(' ') || [];
  if (nameParts.length >= 2) {
    const surname = nameParts[nameParts.length - 1];
    const firstName = nameParts[0];
    const middleNames = nameParts.slice(1, -1);
    
    let middleDisplay = '';
    if (middleNames.length > 0) {
      // All middle names as initials
      middleDisplay = middleNames.map(name => name[0] + '.').join(' ');
    }
    
    return `${surname}, ${firstName} ${middleDisplay}`.trim();
  }
  return student.name || '';
}
import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { useClassData } from '../contexts/ClassDataContext'
import { useQuiz } from '../contexts/QuizContext'

export default function ClassPage({ cls, onBack, onUpdateClass }) {
  const { 
    updateClass, 
    recordAttendance, 
    addPoints: addPointsToStudent, 
    getStudentAttendance,
    getSessionReports,
    addSessionReport,
    deleteSessionReport,
    startSession: startLiveSession,
    endSession: endLiveSession,
    isClassActive,
    getActiveSession,
    updateSessionAttendance,
    getGoalRedemptions,
    getEarnedBadges,
    activeSessions,
    attendanceRecords,
    isConnected
  } = useClassData()
  const { getAllDeployedQuizzesForClass, getArchivedQuizzesForClass, getStudentAttempts, getQuizAttempts, updateAttempt, deleteQuiz } = useQuiz()
  const [students, setStudents] = useState(cls.students || [])
  const [draftName, setDraftName] = useState(cls.name || '')
  const [draftSessions, setDraftSessions] = useState(() => (cls.sessions && cls.sessions.length ? cls.sessions : [{ id: Date.now(), day: 'Monday', startTime: '', endTime: '' }]))
  
  // Keep local state in sync with Firestore updates
  useEffect(() => {
    const studentsWithNames = (cls.students || []).map(student => {
      // If student doesn't have separate name fields, populate them from the name field
      if (!student.first_name && !student.middle_name && !student.last_name && student.name) {
        const parts = student.name.trim().split(/\s+/)
        if (parts.length >= 2) {
          return {
            ...student,
            first_name: parts[0] || '',
            middle_name: parts.length > 2 ? parts.slice(1, parts.length - 1).join(' ') : '',
            last_name: parts[parts.length - 1] || ''
          }
        }
      }
      return student
    })
    setStudents(studentsWithNames)
    setDraftName(cls.name || '')
    setDraftSessions(cls.sessions && cls.sessions.length ? cls.sessions : [{ id: Date.now(), day: 'Monday', startTime: '', endTime: '' }])
  }, [cls.students, cls.name, cls.sessions])
  
  // Force update when students change
  useEffect(() => {
    setForceUpdate(prev => prev + 1)
  }, [students])
  
  const [savingClass, setSavingClass] = useState(false)
  const [newFirstName, setNewFirstName] = useState('')
  const [newMiddleName, setNewMiddleName] = useState('')
  const [newLastName, setNewLastName] = useState('')
  const [newId, setNewId] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [editingStudentId, setEditingStudentId] = useState(null)
  const [importMessage, setImportMessage] = useState('')
  const [sessionStartedAt, setSessionStartedAt] = useState(cls.sessionStartedAt || null)
  const [editingId, setEditingId] = useState(null)
  const [editName, setEditName] = useState('')
  const [editStudentId, setEditStudentId] = useState('')
  const [currentAttendance, setCurrentAttendance] = useState(() => cls.currentAttendance || {})
  // Keep local sessionStartedAt in sync with Firestore-driven active session
  useEffect(() => {
    try {
      const active = activeSessions?.[cls.id] || getActiveSession?.(cls.id)
      if (active && active.startTime) {
        setSessionStartedAt(active.startTime)
      } else if (!active) {
        setSessionStartedAt(null)
      }
    } catch {}
  }, [activeSessions, cls.id])

  // Reflect Firestore attendance live into currentAttendance for this class/session
  useEffect(() => {
    try {
      const active = activeSessions?.[cls.id] || getActiveSession?.(cls.id)
      if (!active?.id) return
      const today = new Date().toISOString().split('T')[0]
      const recordKey = `${cls.id}-${today}`
      const rec = attendanceRecords?.[recordKey]
      if (!rec) return
      
      // Only sync if we don't already have current attendance data
      // This prevents overriding fresh session start data
      if (Object.keys(currentAttendance).length > 0) return
      
      const next = {}
      Object.keys(rec).forEach(k => {
        if (k === 'sessionId' || k === 'sessionActive') return
        const r = rec[k] || {}
        const raw = (r.status || '').toString().toLowerCase()
        let status = 'Absent'
        if (raw === 'present') status = 'Present / On Time'
        else if (raw === 'late' || raw.includes('late')) status = 'Present / Late'
        else if (raw && raw !== 'absent') status = r.status
        next[k] = {
          status,
          points: Number(r.points || 0),
          checkInTime: r.checkInTime || null
        }
      })
      setCurrentAttendance(next)
    } catch {}
  }, [attendanceRecords, activeSessions, cls.id, currentAttendance])
  const sessionReports = getSessionReports(cls.id)
  const [activeTab, setActiveTab] = useState('attendance')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [studentSearchTerm, setStudentSearchTerm] = useState('')
  const [selectedQuizId, setSelectedQuizId] = useState(null)
  const [quizSearch, setQuizSearch] = useState('')
  const [quizFilter, setQuizFilter] = useState('all') // all | active | ended
  // Goals & Badges state (per class)
  // Goals and rewards now from Firestore (cls.goals and cls.rewardLog)
  const goals = cls.goals || []
  const rewardLog = cls.rewardLog || {}
  const [newGoalName, setNewGoalName] = useState('')
  const [newGoalType, setNewGoalType] = useState('points')
  const [newGoalTarget, setNewGoalTarget] = useState(100)
  const [selectedStudentEmail, setSelectedStudentEmail] = useState(null)
  const [selectedAttemptId, setSelectedAttemptId] = useState(null)
  const [showStudentQuizModal, setShowStudentQuizModal] = useState(false)
  const [quizDataVersion, setQuizDataVersion] = useState(0) // Force re-render when quizzes update
  const [selectedBadgeType, setSelectedBadgeType] = useState('early-bird')
  const [customBadgeTitle, setCustomBadgeTitle] = useState('')
  const [customBadgePoints, setCustomBadgePoints] = useState('')
  const [incentiveTitle, setIncentiveTitle] = useState('')
  const [badgesNeeded, setBadgesNeeded] = useState(1)
  const [editingIncentiveId, setEditingIncentiveId] = useState(null)
  const [editingBadgeId, setEditingBadgeId] = useState(null)
  const [essayEditDraft, setEssayEditDraft] = useState(null)
  const [showAddStudent, setShowAddStudent] = useState(false)
  const [showResultsList, setShowResultsList] = useState(false)
  const [expandedStudentEmail, setExpandedStudentEmail] = useState(null)
  const leaderboardRef = React.useRef(null)
  const [leaderboardOverlayStudent, setLeaderboardOverlayStudent] = useState(null)
  const [forceUpdate, setForceUpdate] = useState(0)
  
  // Toast notification state
  const [toastMessage, setToastMessage] = useState('')
  const [showToast, setShowToast] = useState(false)
  
  // Show toast notification
  const displayToast = (message) => {
    setToastMessage(message)
    setShowToast(true)
    setTimeout(() => setShowToast(false), 3000)
  }

  async function ensureExportLibs() {
    const hasHtml2Canvas = typeof window !== 'undefined' && window.html2canvas
    const hasJsPDF = typeof window !== 'undefined' && window.jspdf
    const loaders = []
    if (!hasHtml2Canvas) {
      loaders.push(new Promise((resolve, reject) => {
        const s = document.createElement('script')
        s.src = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js'
        s.onload = () => resolve()
        s.onerror = reject
        document.body.appendChild(s)
      }))
    }
    if (!hasJsPDF) {
      loaders.push(new Promise((resolve, reject) => {
        const s = document.createElement('script')
        s.src = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js'
        s.onload = () => resolve()
        s.onerror = reject
        document.body.appendChild(s)
      }))
    }
    if (loaders.length) await Promise.all(loaders)
  }

  async function exportLeaderboardPDF() {
    try {
      await ensureExportLibs()
      const target = leaderboardRef.current
      if (!target) return
      // Inject temporary export styles
      const styleTag = document.createElement('style')
      styleTag.setAttribute('data-export-style', 'true')
      styleTag.textContent = `
        .exporting [data-export='leaderboard'] { background: #ffffff !important; }
        .exporting [data-export='leaderboard'] * { box-shadow: none !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .exporting .hide-on-export { display: none !important; }
        .exporting [data-export='leaderboard'] .sticky { position: static !important; top: auto !important; }
        .exporting [data-export='leaderboard'] .shadow, 
        .exporting [data-export='leaderboard'] .shadow-sm, 
        .exporting [data-export='leaderboard'] .shadow-lg, 
        .exporting [data-export='leaderboard'] .shadow-xl { box-shadow: none !important; }
        .exporting [data-export='leaderboard'] .break-avoid { break-inside: avoid; page-break-inside: avoid; }
      `
      document.head.appendChild(styleTag)
      document.documentElement.classList.add('exporting')
      const originalWidth = target.style.width
      // Force a stable width for consistent rendering
      target.style.width = '1024px'

      const canvas = await window.html2canvas(target, { scale: 2, useCORS: true, backgroundColor: '#ffffff', logging: false })
      const imgData = canvas.toDataURL('image/png')
      const { jsPDF } = window.jspdf || {}
      const pdf = new jsPDF('p', 'mm', 'a4')
      const pageWidth = pdf.internal.pageSize.getWidth()
      const pageHeight = pdf.internal.pageSize.getHeight()
      const imgWidth = pageWidth
      const imgHeight = (canvas.height * pageWidth) / canvas.width
      let heightLeft = imgHeight
      let position = 0
      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight, undefined, 'FAST')
      heightLeft -= pageHeight
      while (heightLeft > 0) {
        pdf.addPage()
        position = heightLeft - imgHeight
        pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight, undefined, 'FAST')
        heightLeft -= pageHeight
      }
      const safeClass = (cls?.name || 'class').replace(/[^a-z0-9-_]+/gi, '_')
      const fileName = `${safeClass}_leaderboard_report_${new Date().toISOString().slice(0,10)}.pdf`
      pdf.save(fileName)
      // Cleanup
      target.style.width = originalWidth
      document.documentElement.classList.remove('exporting')
      try { document.head.removeChild(styleTag) } catch {}
    } catch (e) {
      console.error('Export PDF failed', e)
      alert('Unable to export PDF. Please try again.')
    }
  }

  // Predefined badge templates for persistence (id, title, subtitle)
  // Note: Predefined badges do NOT use points; they are earned through specific conditions
  const predefinedBadgeTemplates = [
    { id: 'early-bird', title: 'Early Bird', subtitle: 'Present and on time' },
    { id: 'quiz-master', title: 'Quiz Master', subtitle: 'Perfect score on first attempt' },
    { id: 'quillbot', title: 'Quillbot', subtitle: '95%+ AI score on first attempt' },
    { id: 'perfect-attendance', title: 'Perfect Attendance', subtitle: 'Attend all sessions in a week' },
    { id: 'speed-demon', title: 'Speed Demon', subtitle: 'Complete 20+ quizzes with 80%+' },
    { id: 'team-player', title: 'Team Player', subtitle: 'Attempt 30+ quizzes total' },
    { id: 'innovator', title: 'Innovator', subtitle: '90%+ on 15+ different quizzes' },
    { id: 'bookworm', title: 'Bookworm', subtitle: '25+ quizzes with 70%+' },
    { id: 'focused', title: 'Focused', subtitle: '85%+ on first attempt of 10+ quizzes' },
    { id: 'rising-star', title: 'Rising Star', subtitle: 'Improve score by 20% on 5+ retakes' },
    { id: 'streak-master', title: 'Streak Master', subtitle: 'Complete 8+ quizzes in a row' },
    { id: 'consistency-king', title: 'Consistency King', subtitle: '75%+ on 20+ quizzes' }
  ]

  // Helper functions to work directly with Firestore data
  const getActivatedBadges = () => {
    const badges = cls.badges || []
    return new Set(badges.filter(b => b.active).map(b => b.id))
  }

  const getCustomBadges = () => {
    const badges = cls.badges || []
    const templateIds = new Set(predefinedBadgeTemplates.map(t => t.id))
    return badges.filter(b => !templateIds.has(b.id))
  }

  const getGoals = () => {
    return cls.goals || []
  }

  // Handle badge activation - direct Firestore operations
  const handleActivateBadge = () => {
    if (selectedBadgeType === 'custom') {
  const title = formatTitleCase((customBadgeTitle || '').trim())
      if (!title) {
        alert('Please enter a badge title')
        return
      }
      if (!customBadgePoints || customBadgePoints <= 0) {
        alert('Please enter valid points required')
        return
      }
      const existingCustomBadges = getCustomBadges()
      const exists = existingCustomBadges.some(b => (b?.title || '').trim().toLowerCase() === title.toLowerCase())
      if (exists) {
        alert('A custom badge with this title already exists. Please use a different name or delete the existing one.')
        return
      }
  const customBadgeId = `custom-${Date.now()}`
  const newBadge = { id: customBadgeId, title, points: Number(customBadgePoints), category: 'Custom', active: true }
      const currentBadges = cls.badges || []
      const updatedBadges = [...currentBadges, newBadge]
      updateClass(cls.id, { badges: updatedBadges })
      onUpdateClass({ ...cls, badges: updatedBadges })
      setCustomBadgeTitle('')
      setCustomBadgePoints('')
      displayToast(`Custom badge "${title}" added successfully!`)
    } else {
      // Activate predefined badge
      const currentBadges = cls.badges || []
      const templateIds = new Set(predefinedBadgeTemplates.map(t => t.id))
      const existingPredefined = currentBadges.filter(b => templateIds.has(b.id))
      const badge = predefinedBadgeTemplates.find(t => t.id === selectedBadgeType)
      
      // Check if badge is already active
      const existingBadge = existingPredefined.find(b => b.id === selectedBadgeType)
      if (existingBadge && existingBadge.active) {
        alert(`Badge "${badge?.title || 'Badge'}" is already activated!`)
        return
      }
      
      // For predefined badges, preserve existing data and only toggle active status
      const predefined = predefinedBadgeTemplates.map(t => {
        const existing = existingPredefined.find(b => b.id === t.id)
        if (existing) {
          // Preserve existing badge data, just update active status
          return {
            ...existing,
            active: t.id === selectedBadgeType || existing.active
          }
        } else {
          // New predefined badge - no points field
          return {
            id: t.id,
            title: t.title,
            subtitle: t.subtitle,
            active: t.id === selectedBadgeType
          }
        }
      })
      
      const customBadges = currentBadges.filter(b => !templateIds.has(b.id))
      const updatedBadges = [...predefined, ...customBadges]
      console.log('Activating predefined badge:', selectedBadgeType, 'Updated badges:', updatedBadges)
      updateClass(cls.id, { badges: updatedBadges })
      onUpdateClass({ ...cls, badges: updatedBadges })
      displayToast(`Badge "${badge?.title || 'Badge'}" activated successfully!`)
    }
    setSelectedBadgeType('early-bird')
  }

  // Handle badge deactivation - direct Firestore operations
  const handleDeactivateBadge = (badgeId) => {
    const currentBadges = cls.badges || []
    const badge = currentBadges.find(b => b.id === badgeId)
    const updatedBadges = currentBadges.map(badge => 
      badge.id === badgeId ? { ...badge, active: false } : badge
    )
    updateClass(cls.id, { badges: updatedBadges })
    onUpdateClass({ ...cls, badges: updatedBadges })
    displayToast(`Badge "${badge?.title || 'Badge'}" deactivated successfully!`)
  }

  // Activate an existing badge - direct Firestore operations
  const handleActivateExistingBadge = (badgeId) => {
    const currentBadges = cls.badges || []
    const badge = currentBadges.find(b => b.id === badgeId)
    const updatedBadges = currentBadges.map(badge => 
      badge.id === badgeId ? { ...badge, active: true } : badge
    )
    updateClass(cls.id, { badges: updatedBadges })
    onUpdateClass({ ...cls, badges: updatedBadges })
    displayToast(`Badge "${badge?.title || 'Badge'}" activated successfully!`)
  }

  // Handle adding incentive goal - direct Firestore operations
  const handleAddIncentive = () => {
    if (!incentiveTitle.trim()) {
      alert('Please enter an incentive title')
      return
    }
    if (badgesNeeded < 1) {
      alert('Please enter a valid number of badges needed')
      return
    }
  const title = formatTitleCase(incentiveTitle.trim())
    const lc = title.toLowerCase()
    const currentGoals = getGoals()
    const incentiveDup = currentGoals.some(g => (editingIncentiveId ? g.id !== editingIncentiveId : true) && (g?.title || '').trim().toLowerCase() === lc)
    if (incentiveDup) {
      alert('A goal with this name already exists. Please use a different name.')
      return
    }
    if (editingIncentiveId) {
      const updatedGoals = currentGoals.map(g => 
        g.id === editingIncentiveId 
          ? { ...g, title, description: `Earn ${badgesNeeded} badge${badgesNeeded > 1 ? 's' : ''} to receive this incentive`, badgesNeeded }
          : g
      )
      updateClass(cls.id, { goals: updatedGoals })
      onUpdateClass({ ...cls, goals: updatedGoals })
      setEditingIncentiveId(null)
      displayToast(`Goal "${title}" updated successfully!`)
    } else {
      const newGoal = { 
        id: String(Date.now()), 
        title, 
        description: `Earn ${badgesNeeded} badge${badgesNeeded > 1 ? 's' : ''} to receive this incentive`,
        badgesNeeded,
        active: true 
      }
      const updatedGoals = [...currentGoals, newGoal]
      updateClass(cls.id, { goals: updatedGoals })
      onUpdateClass({ ...cls, goals: updatedGoals })
      displayToast(`Goal "${title}" added successfully!`)
    }
    setIncentiveTitle('')
    setBadgesNeeded(1)
  }

  function toggleIncentiveActive(goalId) {
    const currentGoals = getGoals()
    const goal = currentGoals.find(g => g.id === goalId)
    const willBeActive = goal?.active === false ? true : !goal?.active
    const updatedGoals = currentGoals.map(g => 
      g.id === goalId ? { ...g, active: willBeActive } : g
    )
    updateClass(cls.id, { goals: updatedGoals })
    onUpdateClass({ ...cls, goals: updatedGoals })
    displayToast(`Goal "${goal?.title || 'Goal'}" ${willBeActive ? 'activated' : 'deactivated'} successfully!`)
  }

  function deleteIncentive(goalId) {
    const ok = typeof window !== 'undefined' ? window.confirm('Delete this goal? This cannot be undone.') : true
    if (!ok) return
    const currentGoals = getGoals()
    const updatedGoals = currentGoals.filter(g => g.id !== goalId)
    updateClass(cls.id, { goals: updatedGoals })
    onUpdateClass({ ...cls, goals: updatedGoals })
  }

  function deleteCustomBadge(badgeId) {
    const ok = typeof window !== 'undefined' ? window.confirm('Delete this custom badge? This cannot be undone.') : true
    if (!ok) return
    const currentBadges = cls.badges || []
    const updatedBadges = currentBadges.filter(b => b.id !== badgeId)
    updateClass(cls.id, { badges: updatedBadges })
    onUpdateClass({ ...cls, badges: updatedBadges })
  }

  // Goals and rewards now synced from Firestore via cls.goals and cls.rewardLog
  // No localStorage needed; real-time sync via ClassDataContext

  // Listen for quiz updates to refresh the quiz data
  useEffect(() => {
    const handleQuizUpdate = () => {
      // Force a re-render by incrementing the version number
      // This will cause the component to re-render and fetch fresh quiz data
      console.log('Quiz updated - refreshing quiz data in ClassPage')
      setQuizDataVersion(prev => prev + 1)
    }
    
    window.addEventListener('quiz-updated', handleQuizUpdate)
    
    return () => {
      window.removeEventListener('quiz-updated', handleQuizUpdate)
    }
  }, [])

  // Memoize quiz data to ensure it updates when quizDataVersion changes
  const classQuizData = useMemo(() => {
    const activeOrDeployed = getAllDeployedQuizzesForClass ? getAllDeployedQuizzesForClass(cls.id) : []
    const archived = getArchivedQuizzesForClass ? getArchivedQuizzesForClass(cls.id) : []
    
    // Debug: Log quiz data loading
    console.log('ClassPage: Loading quiz data for class:', cls.id, {
      activeOrDeployed: activeOrDeployed.length,
      archived: archived.length,
      activeOrDeployedQuizzes: activeOrDeployed.map(q => ({ name: q.name, activated: q.activated, deployedTo: q.deployedTo, status: q.status })),
      archivedQuizzes: archived.map(q => ({ name: q.name, activated: q.activated, deployedTo: q.deployedTo, status: q.status }))
    })
    
    const combined = [...activeOrDeployed, ...archived]
      .sort((a,b) => {
        // Prioritize savedAt (most recently edited) over deployedAt/archivedAt
        const aTime = new Date(a.savedAt || a.deployedAt || a.archivedAt || 0)
        const bTime = new Date(b.savedAt || b.deployedAt || b.archivedAt || 0)
        return bTime - aTime
      })
    
    console.log('ClassPage: Combined quiz data:', combined.length, 'quizzes')
    return combined
  }, [cls.id, quizDataVersion, getAllDeployedQuizzesForClass, getArchivedQuizzesForClass])

  // Update selectedQuizId when quiz data changes to ensure we select the most recent quiz
  useEffect(() => {
    if (!classQuizData.length) return
    
    let filteredQuizzes = classQuizData
    
    // Apply search filter
    if (quizSearch.trim()) {
      const term = quizSearch.trim().toLowerCase()
      filteredQuizzes = filteredQuizzes.filter(q => (q.name||'').toLowerCase().includes(term))
    }
    
    // Apply status filter
    if (quizFilter === 'active') {
      filteredQuizzes = filteredQuizzes.filter(q => q.activated === true)
    } else if (quizFilter === 'ended') {
      filteredQuizzes = filteredQuizzes.filter(q => q.activated === false)
    }
    // 'all' shows all quizzes (no additional filtering)
    
    if (filteredQuizzes.length > 0) {
      // Check if current selectedQuizId is still valid in the filtered list
      const currentSelected = filteredQuizzes.find(q => q.id === selectedQuizId)
      if (!currentSelected) {
        // If current selection is not in filtered list, select the first (most recent) quiz
        setSelectedQuizId(filteredQuizzes[0].id)
      }
    }
  }, [quizSearch, quizFilter, classQuizData, selectedQuizId])

  function addGoalLocal() {
    const name = newGoalName.trim() || (newGoalType==='points' ? `Reach ${newGoalTarget} pts` : `Collect ${newGoalTarget} badges`)
    const target = Number(newGoalTarget) || 0
    if (target <= 0) { alert('Provide a positive target.'); return }
    const g = { id: `goal_${Date.now()}`, name, type: newGoalType, target }
    const updatedGoals = [g, ...goals]
    updateClass(cls.id, { goals: updatedGoals })
    onUpdateClass({ ...cls, goals: updatedGoals })
    setNewGoalName('')
    setNewGoalTarget(newGoalType==='points'?100:3)
  }
  function removeGoalLocal(id) {
    const updatedGoals = goals.filter(g => g.id !== id)
    updateClass(cls.id, { goals: updatedGoals })
    onUpdateClass({ ...cls, goals: updatedGoals })
  }
  function markReward(studentId, goalId, note='Reward granted') {
    const list = rewardLog[studentId] || []
    const updatedRewardLog = { ...rewardLog, [studentId]: [...list, { goalId, note, ts: new Date().toISOString() }] }
    updateClass(cls.id, { rewardLog: updatedRewardLog })
    onUpdateClass({ ...cls, rewardLog: updatedRewardLog })
  }

  // Badge computation helpers
  function computeBadgesForStudent(student) {
    try {
      const badges = []
      // Early Bird: present and on time in current session
      const att = currentAttendance?.[student?.id]
      if (att && att.status === 'Present / On Time') badges.push('Early Bird')
      // Quiz Master: highest score >=90% in any attempt across this class's quizzes
      const classQuizzes = classQuizData
      let hasHigh = false
      classQuizzes.forEach(q => {
        const atts = getStudentAttempts ? (getStudentAttempts(student?.email, q.id) || []) : []
        const top = atts.reduce((m,a)=> (a && typeof a.score==='number' && a.score>m) ? a.score : m, 0)
        if (top >= 90) hasHigh = true
      })
      if (hasHigh) badges.push('Quiz Master')
      return badges
    } catch (e) {
      console.warn('Badge compute failed:', e)
      return []
    }
  }

  function addStudentManual() {
    const first = newFirstName.trim()
    const middle = newMiddleName.trim()
    const last = newLastName.trim()
  const name = formatTitleCase([first, middle, last].filter(Boolean).join(' '))
    const desiredId = (newId || '').trim()
    const email = (newEmail || '').trim()
    if (!first || !last || !desiredId || !email) {
      window.alert('First Name, Last Name, Student ID, and Student Mail are required.')
      return
    }
    // Enforce unique IDs
    const exists = (students || []).some(s => String(s.id) === String(desiredId) && s.id !== editingId)
    if (exists) {
      window.alert('A student with this ID already exists. IDs must be unique.')
      return
    }
    let next
    if (editingId) {
      next = students.map(s => s.id === editingId ? { 
        id: desiredId, 
        name, 
        email,
        first_name: first,
        middle_name: middle,
        last_name: last
      } : s)
    } else {
      next = [...students, { 
        id: desiredId, 
        name, 
        email,
        first_name: first,
        middle_name: middle,
        last_name: last
      }]
    }
    setStudents(next)
    const updatedClass = { ...cls, students: next }
    console.log('ClassPage: Adding/updating student:', { email, name, classId: cls.id, className: cls.name, totalStudents: next.length })
    updateClass(cls.id, updatedClass)
    onUpdateClass(updatedClass)
    setNewFirstName('')
    setNewMiddleName('')
    setNewLastName('')
    setNewId('')
    setNewEmail('')
    setEditingId(null)
    setEditingStudentId(null)
  }

  // Utilities
  function formatDateTime(value) {
    if (!value) return ''
    return new Date(value).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })
  }
  function formatTime(value) {
    if (!value) return ''
    return new Date(value).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hour12: true })
  }

  // ----- Class details editing -----
  function addDraftSession() {
    setDraftSessions(s => [...s, { id: Date.now() + Math.random(), day: 'Monday', startTime: '', endTime: '' }])
  }
  function removeDraftSession(id) {
  const ok = window.confirm('Delete this session time from the class?')
  if (!ok) return
  setDraftSessions(s => s.filter(x => x.id !== id))
  }
  function updateDraftSession(id, field, value) {
    setDraftSessions(s => s.map(x => (x.id === id ? { ...x, [field]: value } : x)))
  }
  async function saveClassDetails() {
    if (!draftName.trim()) return
    setSavingClass(true)
    const normalized = draftSessions.map(s => ({
      id: s.id,
      day: s.day,
      startTime: s.startTime || '',
      endTime: s.endTime || '',
      time: s.time || (s.startTime && s.endTime ? `${s.startTime} to ${s.endTime}` : ''),
    }))
  const updated = { ...cls, name: formatTitleCase(draftName), sessions: normalized }
    onUpdateClass(updated)
    setSavingClass(false)
    displayToast('Class details saved successfully!')
  }

  function removeStudent(id) {
  const ok = window.confirm('Remove this student from the class? This cannot be undone.')
  if (!ok) return
    const next = students.filter(s => s.id !== id)
    setStudents(next)
    const updatedClass = { ...cls, students: next }
    updateClass(cls.id, updatedClass)
    onUpdateClass(updatedClass)
  }

  function startEdit(s) {
    setEditingId(s.id)
  setEditName(formatTitleCase(s.name))
    setEditStudentId(s.id)
  }

  function confirmEdit() {
    if (!editName.trim() || !String(editStudentId).trim()) {
      window.alert('Student Name and Student ID are required.')
      return
    }
    // Prevent changing to a duplicate ID (except for the same student)
    const duplicate = students.some(s => s.id !== editingId && String(s.id) === String(editStudentId))
    if (duplicate) {
      window.alert('Another student already has this ID. Choose a unique ID.')
      return
    }
  const next = students.map(s => s.id === editingId ? { ...s, id: editStudentId, name: formatTitleCase(editName) } : s)
    setStudents(next)
    onUpdateClass({ ...cls, students: next })
    setEditingId(null)
    setEditName('')
    setEditStudentId('')
  }

  function cancelEdit() {
    setEditingId(null)
    setEditName('')
    setEditStudentId('')
  }

  function parseCsv(text) {
    const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0)
    if (lines.length === 0) return []
    // parse header
    const header = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''))
    const firstIdx = header.findIndex(h => /^(first|first\s*name)$/i.test(h))
    const middleIdx = header.findIndex(h => /^(middle|middle\s*name)$/i.test(h))
    const lastIdx = header.findIndex(h => /^(last|last\s*name)$/i.test(h))
    const idIdx = header.findIndex(h => /student\s*id|^id$/i.test(h))
    const mailIdx = header.findIndex(h => /student\s*mail|email/i.test(h))
    const result = []
    for (let i = 1; i < lines.length; i++) {
      const row = lines[i]
      // simple CSV parsing: handle quoted commas
      const values = []
      let curr = ''
      let inQuotes = false
      for (let j = 0; j < row.length; j++) {
        const ch = row[j]
        if (ch === '"') {
          if (inQuotes && row[j + 1] === '"') { curr += '"'; j++; } else { inQuotes = !inQuotes }
        } else if (ch === ',' && !inQuotes) {
          values.push(curr)
          curr = ''
        } else {
          curr += ch
        }
      }
      values.push(curr)
      const first = firstIdx >= 0 ? (values[firstIdx] || '').trim().replace(/^"|"$/g, '') : ''
      const middle = middleIdx >= 0 ? (values[middleIdx] || '').trim().replace(/^"|"$/g, '') : ''
      const last = lastIdx >= 0 ? (values[lastIdx] || '').trim().replace(/^"|"$/g, '') : ''
      const id = idIdx >= 0 ? (values[idIdx] || '').trim().replace(/^"|"$/g, '') : ''
      const email = mailIdx >= 0 ? (values[mailIdx] || '').trim().replace(/^"|"$/g, '') : ''
  const name = formatTitleCase([first, middle, last].filter(Boolean).join(' '))
      if (first && last && id && email) result.push({ 
        id, 
        name, 
        email,
        first_name: first,
        middle_name: middle,
        last_name: last
      })
    }
    return result
  }

  async function handleImportCsv(file) {
    if (!file) return
    try {
      const text = await file.text()
      const imported = parseCsv(text)
      if (imported.length === 0) {
        setImportMessage('No valid rows found. Ensure each row has First, Last, Student ID and Student Mail')
        setTimeout(() => setImportMessage(''), 4000)
        return
      }
      // Ensure uniqueness by Student ID: allow importing same file, skip duplicate IDs (existing or repeated in file)
      const existingIds = new Set((students || []).map(s => String(s.id)))
      const seen = new Set()
      const uniqueImported = []
      for (const row of imported) {
        const id = (row.id || '').trim()
        if (!id || !row.name || !row.email) continue
        if (existingIds.has(id) || seen.has(id)) continue
        seen.add(id)
        uniqueImported.push({ 
          id, 
          name: formatTitleCase(row.name), 
          email: row.email,
          first_name: row.first_name || '',
          middle_name: row.middle_name || '',
          last_name: row.last_name || ''
        })
      }
      const skipped = imported.length - uniqueImported.length
      const next = [...students, ...uniqueImported]
    setStudents(next)
      const updatedClass = { ...cls, students: next }
      updateClass(cls.id, updatedClass)
      onUpdateClass(updatedClass)
      setImportMessage(`Imported ${uniqueImported.length} students from CSV${skipped > 0 ? ` • Skipped ${skipped} duplicate ID(s)` : ''}`)
      setTimeout(() => setImportMessage(''), 4000)
    } catch (e) {
      setImportMessage('Failed to read CSV')
    setTimeout(() => setImportMessage(''), 4000)
    }
  }

  function startSession() {
    const now = new Date().toISOString()
    // Always reset all students to absent when starting a new session
    const initialized = Object.fromEntries(
      (students || []).map(s => [s.id, { status: 'Absent', points: 0 }])
    )
    setCurrentAttendance(initialized)
    setSessionStartedAt(now)
    
      // Start live session using the new system
      startLiveSession(cls.id, {
        name: `${cls.name} Live Session`,
        description: 'Teacher-initiated live session'
      })
    
    onUpdateClass({ ...cls, sessionStartedAt: now, currentAttendance: initialized })
  }

  function formatStatus(raw) {
    const s = (raw || '').toString()
    if (!s) return 'Absent'
    const lower = s.toLowerCase()
    if (lower === 'absent') return 'Absent'
    if (lower.startsWith('present')) {
      return s
        .replace(/present/i, 'Present')
        .replace(/on time/i, 'On Time')
        .replace(/late/i, 'Late')
    }
    return s.charAt(0).toUpperCase() + s.slice(1)
  }

  async function endSession() {
  const okEnd = window.confirm('End the active session and generate the report?')
  if (!okEnd) return
    // Build CSV from currentAttendance with Time In column (h:mm:ss)
    const headers = ['Name', 'ID', 'Status', 'Time In', 'Points']
    const rows = (students || []).map(s => {
      const att = currentAttendance[s.id] || { status: 'absent', points: 0 }
      // Only show timeIn if not absent
      let timeIn = '';
      const status = (att.status || 'absent').toString().toLowerCase();
      if (status !== 'absent' && att.checkInTime) {
        const d = new Date(att.checkInTime);
        timeIn = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: false });
      }
      return [s.name, s.id, att.status || 'absent', timeIn, String(att.points || 0)]
    })
    const csv = [headers.join(','), ...rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))].join('\n')
    const endedAt = new Date().toISOString()
    const ts = endedAt.replace(/[:T]/g, '-').split('.')[0]
    const safeName = (cls.name || 'class').replace(/[^a-z0-9\-]+/gi, '_')
    const fileName = `${safeName}-attendance-${ts}.csv`
    const studentsSnapshot = (students || []).map(s => {
      const att = currentAttendance[s.id] || { status: 'absent', points: 0 }
      const status = (att.status || 'absent').toString().toLowerCase();
      return {
        id: s.id,
        name: s.name,
        status: att.status || 'absent',
        points: att.points || 0,
        checkInTime: status !== 'absent' && att.checkInTime ? att.checkInTime : null,
        timeIn: status !== 'absent' && att.checkInTime ? new Date(att.checkInTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true }) : null
      }
    })
    const report = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2,8)}`,
      startedAt: sessionStartedAt,
      endedAt,
      fileName,
      csvText: csv,
      students: studentsSnapshot,
    }
    
    // CRITICAL: Wait for report to be saved to Firestore before ending session
    // This ensures badge evaluation can read the report from Firestore
    await addSessionReport(cls.id, report)

    // Clear session
      // End live session using the new system
      // Pass the current report so badge evaluation can use it immediately
      endLiveSession(cls.id, report)
    
    // Reset all students to absent status in attendance tab
    const resetAttendance = Object.fromEntries(
      (students || []).map(s => [s.id, { status: 'Absent', points: 0 }])
    )
    
    setSessionStartedAt(null)
    setCurrentAttendance(resetAttendance)
    onUpdateClass({ ...cls, sessionStartedAt: null, currentAttendance: resetAttendance })
  }

  function downloadReport(rep) {
    const ok = window.confirm(`Download report "${rep.fileName}"?`)
    if (!ok) return
    const blob = new Blob([rep.csvText || ''], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = rep.fileName || 'attendance.csv'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  function deleteReport(repId) {
    const target = sessionReports.find(r => r.id === repId)
    const ok = window.confirm(`Delete report "${target?.fileName || 'this file'}"? This cannot be undone.`)
    if (!ok) return
    deleteSessionReport(cls.id, repId)
    onUpdateClass({ ...cls, sessionReports: getSessionReports(cls.id) })
    
    // Notify student portal of the change
    try { window.dispatchEvent(new Event('session-report-deleted')) } catch {}
  }

  function deleteAllReports() {
    if (sessionReports.length === 0) return
    
    const ok = window.confirm(`Delete all ${sessionReports.length} session report(s)? This action cannot be undone.`)
    if (!ok) return
    
    // Delete all reports
    sessionReports.forEach(report => {
      deleteSessionReport(cls.id, report.id)
    })
    
    onUpdateClass({ ...cls, sessionReports: getSessionReports(cls.id) })
    
    // Notify student portal of the change
    try { window.dispatchEvent(new Event('session-report-deleted')) } catch {}
  }

  function checkInStudent(studentId) {
    const checkInTime = new Date()
    const sessionStart = sessionStartedAt ? new Date(sessionStartedAt) : new Date()
    const timeDifference = checkInTime - sessionStart
    const minutesLate = timeDifference / (1000 * 60) // Convert to minutes
    
    let status, points
    if (minutesLate <= 15) {
      status = 'Present / On Time'
    } else {
      status = 'Present / Late'
    }
    // Points always start at zero; award via +1/+3/+5 controls
    points = 0
    
    setCurrentAttendance(prev => {
      const next = { 
        ...prev, 
        [studentId]: { 
          status, 
          points, 
          checkInTime: checkInTime.toISOString(),
          minutesLate: Math.round(minutesLate)
        } 
      }
      onUpdateClass({ ...cls, currentAttendance: next })
      
        // Update live session attendance if session is active
        if (isClassActive(cls.id)) {
          updateSessionAttendance(cls.id, studentId, {
            status: status.toLowerCase().includes('late') ? 'late' : 'present',
            timeIn: checkInTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }),
            checkInTime: checkInTime.toISOString(),
            points
          })
        }
      
      return next
    })
  }

  function undoCheckIn(studentId) {
    setCurrentAttendance(prev => {
      const next = { 
        ...prev, 
        [studentId]: { 
          status: 'Absent', 
          points: 0,
          checkInTime: null,
          minutesLate: 0
        } 
      }
      onUpdateClass({ ...cls, currentAttendance: next })
      
        // Update live session attendance if session is active
        if (isClassActive(cls.id)) {
          updateSessionAttendance(cls.id, studentId, {
            status: 'absent',
            timeIn: '—',
            checkInTime: null,
            points: 0
          })
        }
      
      return next
    })
  }

  function setAttendanceStatus(studentId, status) {
    setCurrentAttendance(prev => {
      const next = { ...prev, [studentId]: { ...(prev[studentId] || { points: 0 }), status } }
      onUpdateClass({ ...cls, currentAttendance: next })
      
        // Update live session attendance if session is active
        if (isClassActive(cls.id)) {
          updateSessionAttendance(cls.id, studentId, {
            status: status.toLowerCase()
          })
        }
      
      return next
    })
  }

  function addPointsLocal(studentId, delta) {
    setCurrentAttendance(prev => {
      const existing = prev[studentId] || { status: 'Absent', points: 0 }
      const nextPoints = Math.max(0, (existing.points || 0) + delta) // Prevent negative points
      const next = { ...prev, [studentId]: { ...existing, points: nextPoints } }
      onUpdateClass({ ...cls, currentAttendance: next })
      
        // Update live session attendance if session is active
        if (isClassActive(cls.id)) {
          updateSessionAttendance(cls.id, studentId, {
            points: nextPoints
          })
        }
      
      return next
    })
  }

  // Aggregate helpers for Leaderboard
  function getTotalPointsAcrossReports(studentId) {
    let total = 0
    for (const rep of sessionReports) {
      if (rep && Array.isArray(rep.students)) {
        const entry = rep.students.find(s => String(s.id) === String(studentId))
        if (entry && typeof entry.points === 'number') {
          total += entry.points
        } else if (entry && entry.points) {
          const num = Number(entry.points)
          if (!Number.isNaN(num)) total += num
        }
      }
    }
    const currentPts = currentAttendance[studentId]?.points || 0
    return total + currentPts
  }


  return (
    <div className="h-full flex flex-col">
      <div className="w-full mx-0 flex flex-col xl:flex-row flex-1 min-h-0 pb-4 sm:pb-6">
        
        {/* Mobile Header Bar - visible on small/medium/large screens */}
        <div className="xl:hidden bg-white shadow-lg border-b border-gray-200 sticky top-0 z-30">
          <div className="flex items-center justify-between p-4">
            <div className="flex items-center space-x-3">
              <button onClick={onBack} className="text-pink-600 hover:text-pink-800">
                ← Back
              </button>
          <div>
                <h2 className="text-lg font-bold text-pink-700">{formatTitleCase(cls.name)}</h2>
                <div className="text-xs text-pink-600">{cls.strand}</div>
          </div>
            </div>
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-md text-gray-600 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-pink-500 relative z-40"
            >
              <span className="sr-only">Open navigation menu</span>
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          </div>
          
          {/* Mobile Navigation Menu (overlays content instead of pushing) */}
          {mobileMenuOpen && (
            <>
              {/* backdrop */}
              <div
                className="fixed inset-0 z-20 bg-transparent"
                onClick={() => setMobileMenuOpen(false)}
                aria-hidden="true"
              />
              {/* dropdown sheet */}
              <div className="absolute left-0 right-0 top-full z-50 bg-white border-b border-gray-200 shadow-xl rounded-b-2xl">
              <div className="px-2 py-3 space-y-1">
                {[
                  { id: 'attendance', label: '📋 Attendance', icon: '📋' },
                  { id: 'leaderboard', label: '🏆 Leaderboard', icon: '🏆' },
                  { id: 'goals', label: '🎯 Goals', icon: '🎯' },
                  { id: 'quizzes', label: '📝 Quizzes', icon: '📝' },
                  { id: 'manage', label: '👥 Manage Class', icon: '👥' },
                  { id: 'files', label: '📁 Session Files', icon: '📁' }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setActiveTab(tab.id)
                      setMobileMenuOpen(false)
                    }}
                    className={`w-full text-left px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                      activeTab === tab.id
                        ? 'bg-pink-100 text-pink-700 border-l-4 border-pink-600'
                        : 'text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
                {sessionStartedAt && (
                  <div className="px-2 pb-3 pt-1 border-t border-gray-200">
                  <button type="button"
                    onClick={() => { setMobileMenuOpen(false); endSession(); }}
                    className="w-full px-4 py-2 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700"
                  >
                    End Session
                  </button>
            </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Mobile Quick Actions removed per request */}

        {/* Top Bar Navigation for medium screens is disabled to avoid duplication with burger menu */}
        <div className="hidden">
          <div className="p-4">
            <div className="flex items-center justify-between mb-4">
              <button onClick={onBack} className="text-pink-600 hover:text-pink-800">
                ← Back to Dashboard
              </button>
              <div className="text-right">
                <h2 className="text-xl font-bold text-pink-700">{formatTitleCase(cls.name)}</h2>
            <div className="text-sm text-pink-600">Strand: {cls.strand}</div>
          </div>
            </div>
            <nav className="flex space-x-1 overflow-x-auto">
              {[
                { id: 'attendance', label: '📋 Attendance' },
                { id: 'leaderboard', label: '🏆 Leaderboard' },
                { id: 'goals', label: '🎯 Goals' },
                { id: 'quizzes', label: '📝 Quizzes' },
                { id: 'manage', label: '👥 Manage' },
                { id: 'files', label: '📁 Files' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex-shrink-0 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    activeTab === tab.id
                      ? 'bg-pink-100 text-pink-700 border-b-2 border-pink-600'
                      : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>
        </div>

        {leaderboardOverlayStudent && (
          <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/50" onClick={() => setLeaderboardOverlayStudent(null)}>
            <div className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl border border-pink-100" onClick={(e) => e.stopPropagation()}>
              <div className="p-5 flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-gray-200 rounded-full flex items-center justify-center text-gray-600">
                    <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                    </svg>
                  </div>
                  <div>
                    <div className="text-lg font-semibold text-gray-900">{formatLeaderboardName(leaderboardOverlayStudent)}</div>
                    <div className="text-sm text-gray-500">ID: {leaderboardOverlayStudent.id}</div>
                  </div>
                </div>
                <button aria-label="Close" title="Close" className="px-3 py-1.5 rounded-md bg-gray-100 hover:bg-gray-200" onClick={() => setLeaderboardOverlayStudent(null)}>×</button>
              </div>
              <div className="px-5 pb-5 grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h5 className="font-semibold text-gray-800 mb-2">Summary</h5>
                  <div className="space-y-1 text-sm">
                    <div><span className="text-gray-600">Points:</span> <span className="font-semibold">{leaderboardOverlayStudent.totalPoints ?? 0}</span></div>
                    <div>
                      <span className="text-gray-600">Attendance:</span>{' '}
                      {(() => {
                        const sessionsHeld = sessionReports.length
                        const presentCount = sessionReports.reduce((acc, report) => {
                          const list = (report && Array.isArray(report.students)) ? report.students : []
                          const rec = list.find(s => s.id === leaderboardOverlayStudent.id)
                          const present = rec && rec.status && String(rec.status).toLowerCase() !== 'absent'
                          return acc + (present ? 1 : 0)
                        }, 0)
                        const pct = sessionsHeld ? Math.round((presentCount / sessionsHeld) * 100) : 0
                        return <span className="font-semibold">{presentCount}/{sessionsHeld} ({pct}%)</span>
                      })()}
                    </div>
                  </div>
                  <div className="mt-4">
                    <h6 className="text-sm font-semibold text-gray-700 mb-2">Recent activities</h6>
                    <ul className="list-disc pl-5 text-sm text-gray-700 space-y-1">
                      {(() => {
                        try {
                          // Ensure student has valid properties
                          if (!leaderboardOverlayStudent || !leaderboardOverlayStudent.id) {
                            console.log('[Recent Activities] No student data')
                            return <li>No student data available</li>
                          }
                          
                          console.log('[Recent Activities] Student:', leaderboardOverlayStudent.email, leaderboardOverlayStudent.id)
                          
                          // Legacy reward log entries
                          const legacy = (rewardLog[leaderboardOverlayStudent.id] || []).map(e => ({
                            type: 'legacy', goalId: e.goalId, ts: Date.now(), note: e.note
                          }))
                          console.log('[Recent Activities] Legacy entries:', legacy.length)
                          
                          // Goal redemptions recorded by students
                          const allRedemptions = getGoalRedemptions?.(cls.id) || {}
                          console.log('[Recent Activities] All redemptions:', allRedemptions)
                          const redemptions = Object.entries(allRedemptions).flatMap(([goalId, arr]) =>
                            (arr || []).filter(r => r.studentId === leaderboardOverlayStudent.id || r.email === leaderboardOverlayStudent.email)
                              .map(r => ({ type: 'redeem', goalId, ts: new Date(r.at || Date.now()).getTime(), badgesSpent: r.badgesSpent || 0 }))
                          )
                          console.log('[Recent Activities] Redemptions for student:', redemptions.length)
                          
                          // Badge earning events - safely check if function exists
                          let badgeEvents = []
                          if (typeof getEarnedBadges === 'function' && leaderboardOverlayStudent.email) {
                            try {
                              const earnedBadges = getEarnedBadges(cls.id, leaderboardOverlayStudent.email) || []
                              console.log('[Recent Activities] Earned badges:', earnedBadges)
                              const classBadges = cls.badges || []
                              badgeEvents = earnedBadges
                                .filter(eb => eb && eb.badgeId) // Filter out invalid entries
                                .map(eb => {
                                  const badge = classBadges.find(b => b && b.id === eb.badgeId)
                                  return {
                                    type: 'badge',
                                    badgeId: eb.badgeId,
                                    badgeTitle: badge?.title || badge?.name || 'Badge',
                                    ts: new Date(eb.earnedAt || Date.now()).getTime(),
                                    redeemed: eb.redeemed || false
                                  }
                                })
                              console.log('[Recent Activities] Badge events:', badgeEvents.length)
                            } catch (badgeError) {
                              console.error('[Recent Activities] Error fetching badges:', badgeError)
                            }
                          } else {
                            console.log('[Recent Activities] getEarnedBadges not available or no email')
                          }
                          
                          const merged = [...legacy, ...redemptions, ...badgeEvents]
                            .sort((a,b)=> b.ts - a.ts)
                            .slice(0,5)
                          console.log('[Recent Activities] Merged activities:', merged.length)
                          
                          if (!merged.length) return <li>No recent badges/goals yet</li>
                          const goalById = (id) => (goals || []).find(g => g && g.id === id)
                          return merged.map((e, idx) => {
                            try {
                              if (e.type === 'badge') {
                                return <li key={idx}>Earned badge "{e.badgeTitle}"{e.redeemed ? ' (redeemed)' : ''}</li>
                              }
                              const goal = goalById(e.goalId)
                              const title = goal?.name || goal?.title || 'Goal'
                              if (e.type === 'redeem') {
                                return <li key={idx}>Redeemed goal "{title}" — spent {e.badgesSpent} badge{e.badgesSpent>1?'s':''}</li>
                              }
                              return <li key={idx}>Goal activity — "{title}"</li>
                            } catch (itemError) {
                              console.error('[Recent Activities] Error rendering item:', itemError, e)
                              return <li key={idx}>Activity recorded</li>
                            }
                          })
                        } catch (error) {
                          console.error('[Recent Activities] Error rendering recent activities:', error)
                          console.error('[Recent Activities] Error stack:', error.stack)
                          return <li>Error loading recent activities. Check console for details.</li>
                        }
                      })()}
                    </ul>
                  </div>
                </div>
                <div className="min-h-[180px]">
                  <div className="flex items-center justify-between mb-2">
                    <h5 className="font-semibold text-gray-800">Participation points (last 5 sessions)</h5>
                  </div>
                  {(() => {
                    const sorted = [...sessionReports].sort((a,b) => {
                      const da = new Date(a?.endedAt || a?.date || a?.createdAt || 0)
                      const db = new Date(b?.endedAt || b?.date || b?.createdAt || 0)
                      return da - db
                    })
                    const recent = sorted.slice(-5)
                    const pts = recent.map(r => {
                      const list = Array.isArray(r?.students) ? r.students : []
                      const rec = list.find(s => s.id === leaderboardOverlayStudent.id)
                      return Number(rec?.points || 0)
                    })
                    const maxPts = Math.max(1, ...pts)
                    return (
                      <div>
                        <div className="h-40 rounded-xl border border-pink-100 flex items-end gap-6 p-4 bg-pink-50">
                          {pts.map((p, i) => {
                            const h = Math.round((p / maxPts) * 100)
                            const label = (() => {
                              const d = new Date(recent[i]?.endedAt || recent[i]?.date || recent[i]?.createdAt || Date.now())
                              return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                            })()
                            return (
                              <div key={i} className="flex flex-col items-center justify-end gap-1 h-full">
                                <div className="text-[10px] text-gray-600">{p} pts</div>
                                <div className="w-9 rounded-t-md" style={{height: `${h}%`, background: 'linear-gradient(180deg, #f8b4d9, #f472b6)'}} />
                                <div className="text-[10px] text-gray-500 mt-1">{label}</div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })()}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Desktop Sidebar Navigation - hidden by default, visible only on xl screens */}
        <div className="hidden xl:block xl:w-60 2xl:w-64 bg-white shadow-lg h-full flex-shrink-0">
          <div className="p-5 border-b border-gray-200">
            <button onClick={onBack} className="text-pink-600 hover:text-pink-800 mb-0">← Back to Dashboard</button>
          </div>
          
          <nav className="p-4">
            <div className="space-y-2">
              <button
                onClick={() => setActiveTab('attendance')}
                className={`w-full text-left px-4 py-3 rounded-lg transition-colors ${
                  activeTab === 'attendance' 
                    ? 'bg-pink-100 text-pink-700 border-l-4 border-pink-600' 
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                📋 Attendance
              </button>
              <button
                onClick={() => setActiveTab('leaderboard')}
                className={`w-full text-left px-4 py-3 rounded-lg transition-colors ${
                  activeTab === 'leaderboard' 
                    ? 'bg-pink-100 text-pink-700 border-l-4 border-pink-600' 
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                🏆 Leaderboard
              </button>
              <button
                onClick={() => setActiveTab('goals')}
                className={`w-full text-left px-4 py-3 rounded-lg transition-colors ${
                  activeTab === 'goals' 
                    ? 'bg-pink-100 text-pink-700 border-l-4 border-pink-600' 
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                🎯 Goals
              </button>
              <button
                onClick={() => setActiveTab('quizzes')}
                className={`w-full text-left px-4 py-3 rounded-lg transition-colors ${
                  activeTab === 'quizzes' 
                    ? 'bg-pink-100 text-pink-700 border-l-4 border-pink-600' 
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                📝 Quizzes
              </button>
              <button
                onClick={() => setActiveTab('manage')}
                className={`w-full text-left px-4 py-3 rounded-lg transition-colors ${
                  activeTab === 'manage' 
                    ? 'bg-pink-100 text-pink-700 border-l-4 border-pink-600' 
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                👥 Manage Class
              </button>
              <button
                onClick={() => setActiveTab('files')}
                className={`w-full text-left px-4 py-3 rounded-lg transition-colors ${
                  activeTab === 'files' 
                    ? 'bg-pink-100 text-pink-700 border-l-4 border-pink-600' 
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                📁 Session Files
              </button>
              
            </div>
            
          <div className="mt-8 pt-4 border-t border-gray-200">
            {sessionStartedAt ? (
              <button type="button" onClick={endSession} className="w-full px-4 py-2 rounded-lg bg-red-500 text-white hover:bg-red-600">
                End Session
              </button>
            ) : (
              <button onClick={startSession} className="w-full px-4 py-2 rounded-lg bg-pink-600 text-white hover:bg-pink-700">
                Start Session
              </button>
            )}
          </div>
          </nav>
        </div>

        {/* Main Content */}
        <div className="flex-1 pt-3 md:pt-4 xl:pt-0 px-2 sm:px-4 md:px-4 xl:px-6 pb-4 md:pb-6 overflow-y-auto min-h-0 overflow-x-hidden">
          {/* Class Heading (visible on all screens) */}
          <div className="mb-1">
            <h2 className="text-2xl font-bold text-pink-700">{formatTitleCase(cls.name)}</h2>
          </div>
          {/* Session Status Bar */}
        {sessionStartedAt && (
            <div className="mt-1 mb-3 md:mt-2 md:mb-4 lg:mt-3 lg:mb-6 p-3 md:p-4 rounded-lg bg-pink-100 text-pink-700 border border-pink-200">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-2 sm:space-y-0">
                <span className="text-sm md:text-base">📅 Session started: {formatDateTime(sessionStartedAt)}</span>
                <div className="flex items-center justify-between">
                  <span className="text-sm">Active Session ({students.length} students)</span>
                </div>
              </div>
            </div>
          )}
          
          {/* Session Start Button for Mobile/Medium when not started */}
          {!sessionStartedAt && activeTab === 'attendance' && (
            <div className="lg:hidden mt-2 mb-4">
              <button 
                onClick={startSession} 
                className="w-full px-4 py-3 rounded-lg bg-pink-600 text-white hover:bg-pink-700 font-medium text-lg min-h-[52px]"
              >
                🚀 Start Session
              </button>
            </div>
          )}

          {/* Attendance Tab */}
          {activeTab === 'attendance' && (
            <div className="bg-white rounded-lg shadow-lg mt-2 md:mt-3 lg:mt-0">
              {/* Mobile sticky End Session button (top of Attendance content) */}
              {sessionStartedAt && (
                <div className="lg:hidden sticky top-0 z-20 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/80 border-b border-gray-200 px-4 py-3">
                  <button
                    onClick={endSession}
                    className="w-full px-4 py-3 rounded-lg bg-red-500 text-white hover:bg-red-600 font-medium text-lg"
                  >
                    End Session
                  </button>
                </div>
              )}
              <div className="px-3 py-2 md:p-4 border-b border-gray-200">
                <h3 className="text-lg font-semibold text-pink-700">📋 Attendance Management</h3>
                <p className="text-gray-600 mt-0.5 text-sm">Track student attendance and manage points</p>
              </div>
              
              {sessionStartedAt ? (
                <>
                  {/* Desktop Table View - only on extra large screens */}
                  <div className="hidden xl:block overflow-x-visible">
                    <table className="w-full table-auto">
                      <thead className="bg-gray-50 sticky top-0">
                        <tr>
                          <th className="px-3 py-2 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Student ID</th>
                          <th className="px-3 py-2 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                          <th className="px-3 py-2 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                          <th className="px-3 py-2 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Record</th>
                          <th className="px-3 py-2 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Points</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {[...students].sort((a,b) => {
                          const la = (a.name || '').trim().split(/\s+/).pop()?.toLowerCase() || ''
                          const lb = (b.name || '').trim().split(/\s+/).pop()?.toLowerCase() || ''
                          if (la < lb) return -1
                          if (la > lb) return 1
                          return 0
                        }).map((student, index) => {
                          const attendance = currentAttendance[student.id] || { status: 'Absent', points: 0 }
                          const isAbsent = attendance.status === 'Absent' || !attendance.status || attendance.status === 'absent'
                          const isOnTime = attendance.status === 'Present / On Time'
                          const isLate = attendance.status === 'Present / Late'
                          
                          return (
                            <tr key={student.id} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                              <td className="px-3 py-2 whitespace-nowrap text-sm font-medium text-gray-900 text-center">
                                {student.id}
                              </td>
                              <td className="px-3 py-2 whitespace-normal break-words text-sm text-gray-900 text-center">
                                {formatLeaderboardName(student)}
                              </td>
                              <td className="px-3 py-2 whitespace-normal break-words text-center">
                                <span className={`inline-block align-middle px-2 py-0.5 text-[11px] font-semibold rounded-md whitespace-nowrap ${
                                  isOnTime ? 'bg-green-100 text-green-800' :
                                  isLate ? 'bg-orange-100 text-orange-800' :
                                  'bg-gray-100 text-gray-800'
                                }`}>
                                  {formatStatus(attendance.status)}
                                </span>
                                {attendance.checkInTime && (
                                  <div className="hidden lg:block text-[11px] text-gray-500 mt-0.5">
                                    {formatTime(attendance.checkInTime)}
                                    {attendance.minutesLate > 0 && ` (${attendance.minutesLate}min late)`}
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-2 whitespace-nowrap text-center">
                                {isAbsent ? (
                                  <button
                                    onClick={() => checkInStudent(student.id)}
                                    className="px-3 py-1.5 text-sm bg-pink-600 text-white rounded-md hover:bg-pink-700 transition-colors"
                                  >
                                    Present
                                  </button>
                                ) : (
                                  <button
                                    onClick={() => undoCheckIn(student.id)}
                                    className="px-3 py-1.5 text-sm bg-gray-500 text-white rounded-md hover:bg-gray-600 transition-colors"
                                  >
                                    Mark Absent
                                  </button>
                                )}
                              </td>
                              <td className="px-3 py-2 whitespace-nowrap text-center">
                                <div className="flex flex-col items-center gap-1">
                                  <span className="text-sm font-medium text-gray-900">
                                    {attendance.points || 0}
                                  </span>
                                  {!isAbsent && (
                                    <>
                                      <div className="flex items-center gap-1">
                                        <button
                                          onClick={() => addPointsLocal(student.id, 1)}
                                          className="px-2 py-1 text-[11px] bg-pink-600 text-white font-bold rounded hover:bg-pink-700 transition-colors"
                                          style={{ textShadow: '0 1px 2px rgba(0,0,0,0.3)' }}
                                        >
                                          +1
                                        </button>
                                        <button
                                          onClick={() => addPointsLocal(student.id, 3)}
                                          className="px-2 py-1 text-[11px] bg-pink-600 text-white font-bold rounded hover:bg-pink-700 transition-colors"
                                        >
                                          +3
                                        </button>
                                        <button
                                          onClick={() => addPointsLocal(student.id, 5)}
                                          className="px-2 py-1 text-[11px] bg-pink-700 text-white font-bold rounded hover:bg-pink-800 transition-colors"
                                        >
                                          +5
                                        </button>
                                      </div>
                                      <div className="flex items-center gap-1">
                                        <button
                                          onClick={() => addPointsLocal(student.id, -1)}
                                          className="px-2 py-1 text-[11px] bg-gray-200 text-gray-800 rounded hover:bg-gray-300 transition-colors"
                                        >
                                          -1
                                        </button>
                                        <button
                                          onClick={() => addPointsLocal(student.id, -3)}
                                          className="px-2 py-1 text-[11px] bg-gray-200 text-gray-800 rounded hover:bg-gray-300 transition-colors"
                                        >
                                          -3
                                        </button>
                                        <button
                                          onClick={() => addPointsLocal(student.id, -5)}
                                          className="px-2 py-1 text-[11px] bg-gray-300 text-gray-900 rounded hover:bg-gray-400 transition-colors"
                                        >
                                          -5
                                        </button>
                                      </div>
                                    </>
                                  )}
                                </div>
                              </td>
                          </tr>
                        )
                      })}
                    </tbody>
                    </table>
                    
                    {students.length === 0 && (
                      <div className="p-8 text-center text-gray-500">
                        No students found. Add students in the "Manage Class" section.
                      </div>
                    )}
                  </div>

                  {/* Medium and below: use card view (no horizontal scroll) */}

                  {/* Card View for medium/large screens too */}
                  <div className="xl:hidden space-y-3 p-3">
                    {[...students].sort((a,b) => {
                      const la = (a.name || '').trim().split(/\s+/).pop()?.toLowerCase() || ''
                      const lb = (b.name || '').trim().split(/\s+/).pop()?.toLowerCase() || ''
                      if (la < lb) return -1
                      if (la > lb) return 1
                      return 0
                    }).map((student, index) => {
                      const attendance = currentAttendance[student.id] || { status: 'Absent', points: 0 }
                      const isAbsent = attendance.status === 'Absent' || !attendance.status || attendance.status === 'absent'
                      const isOnTime = attendance.status === 'Present / On Time'
                      const isLate = attendance.status === 'Present / Late'
                      
                      return (
                        <div key={student.id} className="bg-white rounded-xl border border-pink-100 p-4 shadow-sm">
                          <div className="flex items-start justify-between mb-2">
                <div>
                              <h4 className="font-semibold text-gray-900 leading-tight">{formatLeaderboardName(student)}</h4>
                              <p className="text-xs text-gray-500">ID: {student.id}</p>
                    </div>
                            <span className={`inline-flex px-3 py-1 text-xs font-semibold rounded-full ${
                              isOnTime ? 'bg-green-100 text-green-800' :
                              isLate ? 'bg-orange-100 text-orange-800' :
                              'bg-gray-100 text-gray-800'
                            }`}>
                              {formatStatus(attendance.status)}
                            </span>
                          </div>
                          
                          {attendance.checkInTime && (
                            <div className="text-xs text-gray-500 mb-3">
                              Check-in: {formatTime(attendance.checkInTime)}
                              {attendance.minutesLate > 0 && ` (${attendance.minutesLate}min late)`}
                            </div>
                          )}
                          
                          <div className="space-y-3">
                            <div className="flex gap-2 w-full">
                              {isAbsent ? (
                                <button
                                  onClick={() => checkInStudent(student.id)}
                                  className="flex-1 px-4 py-2 bg-pink-600 text-white rounded-lg hover:bg-pink-700 text-sm font-semibold"
                                >
                                  Present
                                </button>
                              ) : (
                                <button
                                  onClick={() => undoCheckIn(student.id)}
                                  className="flex-1 px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 text-sm font-semibold"
                                >
                                  Mark Absent
                                </button>
                  )}
                </div>
                            
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-sm font-medium text-gray-900">Points: {attendance.points || 0}</span>
                              {!isAbsent && (
                                <div className="flex flex-col items-end gap-1">
                                  <div className="flex items-center gap-2">
                                    <button onClick={() => addPointsLocal(student.id, 1)} className="px-3 py-1.5 bg-pink-600 text-white font-bold rounded-md hover:bg-pink-700 text-sm">+1</button>
                                    <button onClick={() => addPointsLocal(student.id, 3)} className="px-3 py-1.5 bg-pink-600 text-white font-bold rounded-md hover:bg-pink-700 text-sm">+3</button>
                                    <button onClick={() => addPointsLocal(student.id, 5)} className="px-3 py-1.5 bg-pink-700 text-white font-bold rounded-md hover:bg-pink-800 text-sm">+5</button>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <button onClick={() => addPointsLocal(student.id, -1)} className="px-3 py-1.5 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300 text-sm">-1</button>
                                    <button onClick={() => addPointsLocal(student.id, -3)} className="px-3 py-1.5 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300 text-sm">-3</button>
                                    <button onClick={() => addPointsLocal(student.id, -5)} className="px-3 py-1.5 bg-gray-300 text-gray-900 rounded-md hover:bg-gray-400 text-sm">-5</button>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      )
                    })}
                    
                    {students.length === 0 && (
                      <div className="p-4 text-center text-gray-500">
                        <div className="text-sm mb-2">👥 No students yet</div>
                        <p className="text-xs">Add students in the "Manage Class" section to get started.</p>
                      </div>
                    )}
                  </div>
                    </>
                  ) : (
                <div className="p-4 text-center">
                  <div className="text-gray-500 mb-2 text-sm">Session not started</div>
                  <p className="text-xs text-gray-600">Start a session to begin tracking attendance and awarding points.</p>
                </div>
                  )}
                </div>
          )}

          {/* Leaderboard Tab */}
          {activeTab === 'leaderboard' && (
            <div className="bg-white rounded-lg shadow-lg mt-2 md:mt-3 lg:mt-0">
              {/* Header Section */}
              <div className="p-6 border-b border-gray-200">
                <div className="flex items-center justify-between gap-4">
                  {/* Title */}
                  <div>
                    <h3 className="text-xl font-semibold text-pink-700">🏆 Leaderboard</h3>
                    <div className="text-gray-600 font-normal text-base -mt-0.5">Student performance rankings</div>
                  </div>
                  
                  {/* Search and Controls */}
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <input
                        type="text"
                        placeholder="Search name or ID"
                        value={studentSearchTerm}
                        onChange={(e) => setStudentSearchTerm(e.target.value)}
                        className="pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-300 focus:border-pink-400 w-full sm:w-64"
                      />
                      <div className="absolute left-3 top-2.5 text-gray-400">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                      </div>
                    </div>
                    
                    <button onClick={exportLeaderboardPDF} className="flex items-center gap-2 px-4 py-2 bg-pink-600 text-white rounded-lg hover:bg-pink-700 transition-colors h-10">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      <span className="hidden sm:inline">Export</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="p-6" ref={leaderboardRef} data-export="leaderboard">
                {/* Insight Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                  {/* Most Improved */}
                  <div className="bg-gradient-to-br from-green-50 to-green-100 border border-green-200 rounded-xl p-4">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="font-semibold text-green-800">Daily Points Improvement</h4>
                      <div className="w-8 h-8 bg-green-500 rounded-full flex items-center justify-center">
                        <span className="text-white text-sm font-bold">↑</span>
                      </div>
                    </div>
                    <div className="text-sm text-green-700">
                      {(() => {
                        // Calculate most improved students based on participation points
                        if (sessionReports.length < 2) {
                          return <span className="text-gray-500">Need more data</span>
                        }
                        
                        const studentImprovements = students.map(student => {
                          const sortedReports = sessionReports.sort((a, b) => {
                            const dateA = new Date(a.date || a.createdAt || a.endedAt || 0)
                            const dateB = new Date(b.date || b.createdAt || b.endedAt || 0)
                            return dateB - dateA // Most recent first
                          })
                          
                          const lastSession = sortedReports[0]
                          const previousSession = sortedReports[1]
                          
                          const lastSessionPoints = lastSession?.students?.find(s => s.id === student.id)?.points || 0
                          const previousSessionPoints = previousSession?.students?.find(s => s.id === student.id)?.points || 0
                          
                          const improvement = lastSessionPoints - previousSessionPoints
                          
                          return {
                            student,
                            improvement,
                            lastSessionPoints,
                            previousSessionPoints
                          }
                        })
                        
                        // Filter only positive improvements and sort by improvement amount
                        const positiveImprovements = studentImprovements
                          .filter(item => item.improvement > 0)
                          .sort((a, b) => b.improvement - a.improvement)
                          .slice(0, 3) // Get top 3
                        
                        if (positiveImprovements.length === 0) {
                          return <span className="text-gray-500">No improvements this session</span>
                        }
                        
                        return (
                          <div className="space-y-2">
                            {positiveImprovements.map((item, index) => (
                              <div key={item.student.id} className="flex justify-between items-center">
                                <div>
                                  <div className="text-xs">
                                    <span className="font-bold">{getDisplayName(item.student)}</span> improved by <span className="font-bold">{item.improvement} points</span>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )
                      })()}
                    </div>
                  </div>

                  {/* Needs Attention */}
                  <div className="bg-gradient-to-br from-orange-50 to-orange-100 border border-orange-200 rounded-xl p-4">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="font-semibold text-orange-800">Needs Attention</h4>
                      <div className="w-8 h-8 bg-orange-500 rounded-full flex items-center justify-center">
                        <span className="text-white text-sm font-bold">!</span>
                      </div>
                    </div>
                    <div className="text-sm text-orange-700">
                      {(() => {
                        // Find students who need attention based on consecutive or total absences
                        if (sessionReports.length === 0) {
                          return <span className="text-gray-500">No session data</span>
                        }
                        
                        const sortedReports = sessionReports.sort((a, b) => {
                          const dateA = new Date(a.date || a.createdAt || a.endedAt || 0)
                          const dateB = new Date(b.date || b.createdAt || b.endedAt || 0)
                          return dateB - dateA // Most recent first
                        })
                        
                        const studentsNeedingAttention = students.filter(student => {
                          // Count consecutive absences from most recent sessions
                          let consecutiveCount = 0
                          for (let i = 0; i < sortedReports.length; i++) {
                            const studentRecord = sortedReports[i].students?.find(s => s.id === student.id)
                            if (studentRecord?.status === 'absent') {
                              consecutiveCount++
                            } else {
                              break // Stop counting when we hit a non-absent session
                            }
                          }
                          
                          // Check for 5 or more total absences
                          const totalAbsent = sortedReports.reduce((count, report) => {
                            const studentRecord = report.students?.find(s => s.id === student.id)
                            return count + (studentRecord?.status === 'absent' ? 1 : 0)
                          }, 0)
                          
                          return consecutiveCount >= 3 || totalAbsent >= 5
                        })
                        
                        if (studentsNeedingAttention.length === 0) {
                          return <span className="text-green-600">All students doing well!</span>
                        }
                        
                        // Separate students into two groups
                        const consecutiveAbsentStudents = []
                        const totalAbsentStudents = []
                        
                        studentsNeedingAttention.forEach(student => {
                          // Count consecutive absences from most recent sessions
                          let consecutiveCount = 0
                          for (let i = 0; i < sortedReports.length; i++) {
                            const studentRecord = sortedReports[i].students?.find(s => s.id === student.id)
                            if (studentRecord?.status === 'absent') {
                              consecutiveCount++
                            } else {
                              break // Stop counting when we hit a non-absent session
                            }
                          }
                          
                          const totalAbsent = sortedReports.reduce((count, report) => {
                            const studentRecord = report.students?.find(s => s.id === student.id)
                            return count + (studentRecord?.status === 'absent' ? 1 : 0)
                          }, 0)
                          
                          if (consecutiveCount >= 3) {
                            consecutiveAbsentStudents.push({ student, consecutiveCount })
                          }
                          if (totalAbsent >= 5) {
                            totalAbsentStudents.push({ student, totalAbsent })
                          }
                        })
                        
                        return (
                          <div className="space-y-3">
                            {consecutiveAbsentStudents.length > 0 && (
                              <div>
                                <div className="text-xs font-semibold text-orange-800 mb-1">Consecutive Absences:</div>
                                <div className="text-xs text-orange-700">
                                  {consecutiveAbsentStudents.map((item, index) => 
                                    <span key={item.student.id}>
                                      <span className="font-bold">{getDisplayName(item.student)}</span> ({item.consecutiveCount})
                                      {index < consecutiveAbsentStudents.length - 1 ? ', ' : ''}
                                    </span>
                                  )}
                                </div>
                              </div>
                            )}
                            
                            {totalAbsentStudents.length > 0 && (
                              <div>
                                <div className="text-xs font-semibold text-orange-800 mb-1">5+ Absences:</div>
                                <div className="text-xs text-orange-700">
                                  {totalAbsentStudents.map((item, index) => 
                                    <span key={item.student.id}>
                                      <span className="font-bold">{getDisplayName(item.student)}</span> ({item.totalAbsent})
                                      {index < totalAbsentStudents.length - 1 ? ', ' : ''}
                                    </span>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        )
                      })()}
                    </div>
                  </div>

                  {/* Class Engagement */}
                  <div className="bg-gradient-to-br from-blue-50 to-blue-100 border border-blue-200 rounded-xl p-4">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="font-semibold text-blue-800">Class Engagement</h4>
                      <div className="w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center">
                        <span className="text-white text-sm font-bold">%</span>
                      </div>
                    </div>
                    <div className="text-sm text-blue-700">
                      {(() => {
                        // Check if there's an active session for today's engagement
                        const activeSession = activeSessions?.[cls.id] || getActiveSession?.(cls.id)
                        
                        if (activeSession && Object.keys(currentAttendance).length > 0) {
                          // Calculate today's engagement based on current session
                          const totalStudents = students.length
                          const participatingStudents = Object.values(currentAttendance).filter(att => {
                            // Participating = students who got points (points > 0)
                            return (att.points || 0) > 0
                          }).length
                          
                          const engagementRate = totalStudents > 0 ? (participatingStudents / totalStudents) * 100 : 0
                          
                          return (
                            <div>
                              <div className="font-medium text-lg">{Math.round(engagementRate)}%</div>
                              <div className="text-xs text-blue-600">Today's Class Engagement</div>
                            </div>
                          )
                        } else {
                          // No active session - show historical data or no data message
                        if (sessionReports.length === 0) {
                          return <span className="text-gray-500">No session data</span>
                        }
                        
                          // Calculate percentage based on total possible participation
                        const totalPossibleParticipation = students.length * sessionReports.length
                        
                        // Calculate actual participation across all sessions
                        const actualParticipation = sessionReports.reduce((total, report) => {
                          const presentCount = report.students?.filter(s => {
                            const status = s.status?.toLowerCase() || ''
                            return status === 'present' || 
                                   status.includes('present') || 
                                   status === 'present / on time' || 
                                   status === 'present / late'
                          }).length || 0
                          return total + presentCount
                        }, 0)
                        
                        // Calculate percentage: (actual / total possible) × 100
                        const participationRate = totalPossibleParticipation > 0 ? (actualParticipation / totalPossibleParticipation) * 100 : 0
                        
                        return (
                          <div>
                            <div className="font-medium text-lg">{Math.round(participationRate)}%</div>
                              <div className="text-xs text-blue-600">Students participating in {sessionReports.length} sessions</div>
                          </div>
                        )
                        }
                      })()}
                    </div>
                  </div>
                </div>

                {/* Summary Statistics */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 mb-8">
                  {/* Attendance Trend */}
                  <div className="bg-white border border-gray-200 rounded-xl p-4 col-span-1 sm:col-span-1 lg:col-span-9">
                    <h4 className="font-semibold text-gray-800 mb-3">Class attendance over time</h4>
                    <div className="border-b border-gray-200 mb-3"></div>
                    {sessionReports.length === 0 ? (
                      <div className="text-sm text-gray-500">No session history</div>
                    ) : (
                      <div className="h-48">
                        <svg width="100%" height="100%" viewBox="0 0 400 180" className="overflow-visible">
                          {(() => {
                            const lastReports = sessionReports.slice(0, 7).sort((a, b) => {
                              const dateA = new Date(a.date || a.createdAt || a.endedAt || 0)
                              const dateB = new Date(b.date || b.createdAt || b.endedAt || 0)
                              return dateA - dateB
                            })
                            const percentages = lastReports.map(report => {
                              const present = Array.isArray(report.students) ? 
                                report.students.filter(s => String(s.status).toLowerCase() !== 'absent').length : 0
                          const total = students.length || 1
                              return (present / total) * 100
                            })
                            
                            const width = 380
                            const height = 160
                            const padding = 10
                            const step = percentages.length > 1 ? (width - padding * 2) / (percentages.length - 1) : 0
                            
                            // Create line path
                            const points = percentages.map((pct, i) => {
                              const x = padding + i * step
                              const y = height - padding - (pct / 100) * (height - padding * 2)
                              return `${x},${y}`
                            }).join(' ')
                            
                        return (
                              <>
                                {/* Grid lines */}
                                <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="#e5e7eb" strokeWidth="1"/>
                                <line x1={padding} y1={padding} x2={width - padding} y2={padding} stroke="#e5e7eb" strokeWidth="1"/>
                                <line x1={padding} y1={height/2} x2={width - padding} y2={height/2} stroke="#f3f4f6" strokeWidth="1"/>
                                
                                {/* Line */}
                                <polyline 
                                  fill="none" 
                                  stroke="#8b5cf6" 
                                  strokeWidth="2" 
                                  points={points}
                                />
                                
                                {/* Points */}
                                {percentages.map((pct, i) => {
                                  const x = padding + i * step
                                  const y = height - padding - (pct / 100) * (height - padding * 2)
                                  return (
                                    <circle 
                                      key={i}
                                      cx={x} 
                                      cy={y} 
                                      r="3" 
                                      fill="#8b5cf6"
                                    />
                                  )
                                })}
                                
                                {/* Date labels */}
                                {lastReports.map((report, i) => {
                                  const x = padding + i * step
                                  const date = new Date(report.date || report.createdAt || Date.now())
                                  const dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                                  return (
                                    <text 
                                      key={i}
                                      x={x} 
                                      y={height - 2} 
                                      textAnchor="middle" 
                                      fontSize="8" 
                                      fill="#6b7280"
                                    >
                                      {dateStr}
                                    </text>
                                  )
                                })}
                              </>
                            )
                          })()}
                            </svg>
                          </div>
                    )}
                </div>

                  {/* Attendance Percentage */}
                  <div className="bg-white border border-gray-200 rounded-xl p-4 flex flex-col items-center justify-center col-span-1 sm:col-span-1 lg:col-span-3">
                    <h4 className="font-semibold text-gray-800 mb-3">Attendance Chart</h4>
                    <div className="border-b border-gray-200 mb-3"></div>
                    {students.length === 0 ? (
                      <div className="text-sm text-gray-500">No students</div>
                    ) : (
                      <>
                        {sessionStartedAt ? (
                          // Pie chart when session is active
                          <div className="relative" style={{ width: '140px', height: '140px' }}>
                            <svg viewBox="0 0 160 160" className="transform -rotate-90" style={{ width: '140px', height: '140px' }}>
                              <circle cx="80" cy="80" r="60" fill="#f3f4f6" stroke="#e5e7eb" strokeWidth="2" />
                              {(() => {
                        const present = students.filter(s => {
                          const att = currentAttendance[s.id]
                          return att && att.status && att.status !== 'Absent' && att.status !== 'absent'
                        }).length
                        const absent = students.length - present
                        const total = students.length
                        const presentPct = total > 0 ? Math.round((present / total) * 100) : 0
                        const absentPct = 100 - presentPct
                        
                        return (
                                  <>
                                <circle 
                                  cx="80" cy="80" r="60" 
                                  fill="none" 
                                  stroke="#10b981" 
                                  strokeWidth="10"
                                  strokeDasharray={`${(presentPct / 100) * 377} 377`}
                                  strokeLinecap="round"
                                />
                                <circle 
                                  cx="80" cy="80" r="60" 
                                  fill="none" 
                                  stroke="#ef4444" 
                                  strokeWidth="10"
                                  strokeDasharray={`${(absentPct / 100) * 377} 377`}
                                  strokeDashoffset={`-${(presentPct / 100) * 377}`}
                                  strokeLinecap="round"
                                />
                                  </>
                                )
                              })()}
                              </svg>
                              <div className="absolute inset-0 flex items-center justify-center">
                                <div className="text-center">
                                <div className="text-sm font-bold text-pink-600">
                                  {(() => {
                                    const present = students.filter(s => {
                                      const att = currentAttendance[s.id]
                                      return att && att.status && att.status !== 'Absent' && att.status !== 'absent'
                                    }).length
                                    return Math.round((present / students.length) * 100)
                                  })()}%
                                </div>
                                  <div className="text-sm text-gray-500">Present</div>
                                </div>
                              </div>
                            </div>
                        ) : (
                          // No session message when no session is started
                          <div className="text-center">
                            <div className="text-sm text-gray-500">No session at the moment</div>
                          </div>
                        )}
                      </>
                    )}
                  </div>


                  {/* Additional Stats */}
                  <div className="grid grid-cols-3 gap-4 col-span-1 sm:col-span-2 lg:col-span-12">
                    <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-center">
                      <div className="text-2xl font-bold text-green-700">{students.length}</div>
                      <div className="text-xs text-green-600">Total Sutdents</div>
                  </div>
                    <div className="bg-purple-50 border border-purple-200 rounded-xl p-3 text-center">
                      <div className="text-2xl font-bold text-purple-700">{sessionReports.length}</div>
                      <div className="text-xs text-purple-600">Sessions Held</div>
                    </div>
                    <div className="bg-orange-50 border border-orange-200 rounded-xl p-3 text-center">
                      <div className="text-2xl font-bold text-orange-700">
                        {(() => {
                          if (sessionReports.length === 0) return 0
                          const totalPointsAllSessions = sessionReports.reduce((acc, report) => {
                            if (report && Array.isArray(report.students)) {
                              return acc + report.students.reduce((studentAcc, student) => {
                                return studentAcc + (student.points || 0)
                              }, 0)
                            }
                            return acc
                          }, 0)
                          return Math.round(totalPointsAllSessions / sessionReports.length)
                        })()}
                  </div>
                      <div className="text-xs text-orange-600">Avg Points/Day</div>
                  </div>
                    </div>
                  </div>

                {/* Student Rankings */}
                <div className="mb-8">
                  <div className="flex items-center gap-2 mb-4">
                    <span className="text-xl">🏆</span>
                    <h4 className="text-lg font-semibold text-gray-800">Student Rankings</h4>
                </div>

                  <div key={forceUpdate} className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {students.length > 0 ? (() => {
                      const topStudents = [...students]
                        .map(s => ({
                          ...s,
                          totalPoints: getTotalPointsAcrossReports(s.id),
                          attendanceRate: sessionReports.length > 0 ? 
                            Math.round((sessionReports.reduce((acc, report) => {
                              const studentReport = (report && report.students && Array.isArray(report.students))
                                ? report.students.find(r => r.id === s.id)
                                : null
                              return acc + (studentReport && studentReport.status && String(studentReport.status).toLowerCase() !== 'absent' ? 1 : 0)
                            }, 0) / sessionReports.length * 100)) : 0
                        }))
                        .sort((a, b) => {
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
                        .slice(0, 3)
                      
                      return topStudents.map((student, index) => {
                        const colors = [
                          'bg-yellow-100 border-yellow-300',
                          'bg-gray-100 border-gray-300', 
                          'bg-pink-100 border-pink-300'
                        ]
                        
                        return (
                          <button type="button" onClick={() => setLeaderboardOverlayStudent(student)} key={`${student.id}-${student.name}`} className={`text-left p-3 sm:p-4 rounded-xl border ${colors[index]} h-full flex flex-col hover:shadow-lg hover:scale-105 transition-all duration-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-pink-300`}>
                            <div className="flex items-start gap-3 mb-3">
                              <div className="w-8 h-8 sm:w-10 sm:h-10 bg-gray-300 rounded-full flex items-center justify-center text-gray-600 flex-shrink-0">
                                <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="currentColor" viewBox="0 0 20 20">
                                  <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                                </svg>
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="font-semibold text-gray-800 text-sm sm:text-base leading-tight break-words overflow-wrap-anywhere">
                                  {formatLeaderboardName(student)}
                            </div>
                                <div className="text-xs sm:text-sm text-gray-500">ID: {student.id}</div>
                            </div>
                              </div>
                            <div className="mt-auto">
                              <div className="grid grid-cols-2 gap-2">
                                <div className="text-center">
                                  <div className="text-lg sm:text-xl font-bold text-gray-800">{student.totalPoints}</div>
                                  <div className="text-xs text-gray-600">Points</div>
                              </div>
                                <div className="text-center">
                                  <div className="text-lg sm:text-xl font-bold text-green-600">{student.attendanceRate}%</div>
                                  <div className="text-xs text-gray-600">Attendance</div>
                                </div>
                              </div>
                            </div>
                          </button>
                        )
                      })
                    })() : (
                      <div className="col-span-3 text-center text-gray-500 py-8">
                        No students to display
                      </div>
                    )}
              </div>
            </div>

                {/* Detailed Leaderboard */}
                <div key={`detailed-${forceUpdate}`} className="space-y-2 sm:space-y-3 pb-4">
                {students.length > 0 ? (() => {
                    // Get all students with their data
                    const allStudentsWithData = [...students]
                      .filter(student => {
                        if (!studentSearchTerm) return true
                        const searchLower = studentSearchTerm.toLowerCase()
                        return student.name.toLowerCase().includes(searchLower) || 
                               student.id.toString().includes(searchLower)
                      })
                      .map(student => {
                        const attendance = currentAttendance[student.id] || { status: 'Absent', points: 0 }
                        const totalPoints = getTotalPointsAcrossReports(student.id)
                        const isPresent = attendance.status && attendance.status !== 'Absent' && attendance.status !== 'absent'
                        const attendanceRate = sessionReports.length > 0 ? 
                          (sessionReports.reduce((acc, report) => {
                            const studentReport = (report && report.students && Array.isArray(report.students))
                              ? report.students.find(s => s.id === student.id)
                              : null
                            return acc + (studentReport && studentReport.status && String(studentReport.status).toLowerCase() !== 'absent' ? 1 : 0)
                          }, 0) / sessionReports.length * 100) : (isPresent ? 100 : 0)
                        
                        return {
                          ...student,
                          totalPoints,
                          attendanceRate: Math.round(attendanceRate),
                          isPresent,
                          formattedName: formatLeaderboardName(student)
                        }
                      })
                      .sort((a, b) => {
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

                    // Get top 3 student IDs to exclude them from detailed list
                    const top3Ids = allStudentsWithData.slice(0, 3).map(s => s.id)
                    
                    // Get remaining students (excluding top 3)
                    const remainingStudents = allStudentsWithData.filter(student => !top3Ids.includes(student.id))
                    
                    return remainingStudents.map((student, index) => {
                        const rank = index + 4 // Start ranking from 4 since we skipped top 3
                        const hasImprovement = student.totalPoints > 0 && index > 0
                        
                        return (
                          <button type="button" onClick={() => setLeaderboardOverlayStudent(student)} key={`${student.id}-${student.name}-detailed`} className="text-left bg-white border border-gray-200 rounded-xl p-3 sm:p-4 hover:shadow-lg hover:scale-105 transition-all duration-200 cursor-pointer w-full focus:outline-none focus:ring-2 focus:ring-pink-300 mb-2">
                            <div className="flex items-start gap-3">
                              <div className="flex items-center justify-center w-6 h-6 sm:w-8 sm:h-8 rounded-full font-bold text-xs sm:text-sm bg-pink-100 text-pink-700 flex-shrink-0">
                                  {rank}
                                </div>
                              <div className="w-8 h-8 sm:w-10 sm:h-10 bg-gray-300 rounded-full flex items-center justify-center text-gray-600 flex-shrink-0">
                                <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="currentColor" viewBox="0 0 20 20">
                                  <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                                </svg>
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="font-semibold text-gray-800 text-sm sm:text-base leading-tight break-words overflow-wrap-anywhere">
                                  {formatLeaderboardName(student)}
                              </div>
                                <div className="text-xs sm:text-sm text-gray-500">ID: {student.id}</div>
                            </div>
                              <div className="flex items-center gap-4 sm:gap-6 flex-shrink-0">
                                <div className="text-center min-w-[50px]">
                                  <div className="text-sm sm:text-lg font-bold text-gray-800">{student.totalPoints}</div>
                                <div className="text-xs text-gray-500">Points</div>
                              </div>
                                <div className="text-center min-w-[60px]">
                                  <div className="text-sm sm:text-lg font-bold text-green-600">{student.attendanceRate}%</div>
                                <div className="text-xs text-gray-500">Attendance</div>
                              </div>
                              </div>
                            </div>
                          </button>
                        )
                      })
                    })() : (
                    <div className="text-center py-12 text-gray-500">
                      <div className="text-2xl mb-2">🏆</div>
                      <div className="text-lg font-medium">No students yet</div>
                      <p className="text-sm">Add students to see the leaderboard rankings.</p>
                  </div>
                )}
                </div>
              </div>
            </div>
          )}

          {/* Quizzes Tab */}
          {activeTab === 'quizzes' && (
            <div className="flex-1 bg-white rounded-lg shadow-lg overflow-x-hidden mt-2 md:mt-3 lg:mt-0 min-h-[calc(100svh-180px)]">
              <div className="p-6 border-b border-gray-200">
                <h3 className="text-xl font-semibold text-pink-700">📝 Quiz Topics</h3>
                <p className="text-gray-600 mt-1">Select a quiz to view student results and manage quiz content</p>
              </div>
              <div className="p-6">

              {/* Quiz Dropdown, Search and Filters */}
              <div className="mb-6 p-4 bg-pink-50 rounded-xl border border-pink-200 overflow-hidden">
                {/* Layout: Search on top; below it Select Quiz (left) and Filter (right) side by side */}
                <div className="flex flex-col gap-3 w-full">
                  {/* Top row: Search */}
                  <div className="flex items-center gap-2 w-full">
                    <div className="text-sm font-medium text-pink-700 whitespace-nowrap">Search:</div>
                    <input
                      type="text"
                      value={quizSearch}
                      onChange={e=>setQuizSearch(e.target.value)}
                      placeholder="Search quizzes by name"
                      className="w-full px-3 py-2 rounded-lg border border-pink-200 focus:outline-none focus:ring-2 focus:ring-pink-300 focus:border-pink-400"
                    />
                  </div>

                  {/* Bottom row: Select + Filter */}
                  <div className="flex flex-wrap items-end gap-3 w-full">
                    {/* Select Quiz */}
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <div className="text-sm font-medium text-pink-700 whitespace-nowrap">Select Quiz:</div>
                    <select
                      value={selectedQuizId || ''}
                      onChange={(e) => setSelectedQuizId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-pink-200 focus:outline-none focus:ring-2 focus:ring-pink-300 focus:border-pink-400 bg-white truncate"
                    >
                      {(() => {
                        let all = classQuizData
                        
                        // Apply search filter
                        if (quizSearch.trim()) {
                          const term = quizSearch.trim().toLowerCase()
                          all = all.filter(q => (q.name||'').toLowerCase().includes(term))
                        }
                        
                        // Apply status filter
                        if (quizFilter === 'active') {
                          all = all.filter(q => q.activated === true)
                        } else if (quizFilter === 'ended') {
                          all = all.filter(q => q.activated === false)
                        }
                        // 'all' shows all quizzes (no additional filtering)
                        return all.map(q => {
                          // Handle Firestore timestamp conversion
                          let dateStr = ''
                          if (!q.activated) {
                            // For deactivated quizzes, show the deactivation date
                            if (q.deactivatedAt) {
                              try {
                                const date = q.deactivatedAt.toDate ? q.deactivatedAt.toDate() : new Date(q.deactivatedAt)
                                dateStr = date.toLocaleDateString()
                              } catch (e) {
                                dateStr = 'Ended'
                              }
                            } else {
                              dateStr = 'Ended'
                            }
                          } else if (q.deployedAt) {
                            try {
                              const date = q.deployedAt.toDate ? q.deployedAt.toDate() : new Date(q.deployedAt)
                              dateStr = date.toLocaleDateString()
                            } catch (e) {
                              dateStr = 'Invalid Date'
                            }
                          } else if (q.archivedAt) {
                            try {
                              const date = q.archivedAt.toDate ? q.archivedAt.toDate() : new Date(q.archivedAt)
                              dateStr = date.toLocaleDateString()
                            } catch (e) {
                              dateStr = 'Invalid Date'
                            }
                          }
                          
                          return (
                          <option key={q.id} value={q.id}>
                              {q.name} {q.activated ? '(Active)' : '(Ended)'} - {dateStr}
                          </option>
                          )
                        })
                      })()}
                    </select>
                  </div>
                  
                    {/* Quiz Status Filter */}
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-sm font-medium text-pink-700 whitespace-nowrap">Filter:</div>
                      <select
                        value={quizFilter}
                        onChange={(e) => setQuizFilter(e.target.value)}
                        className="w-24 px-2 py-2 rounded-lg border border-pink-200 bg-pink-50 text-pink-700 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500 focus:border-transparent"
                      >
                        <option value="all">All</option>
                        <option value="active">Active</option>
                        <option value="ended">Ended</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* End responsive controls */}
              </div>

              <div className="space-y-6">
                {(() => {
                  let all = classQuizData
                  // Deployed quizzes should always show regardless of activation status
                  // Apply search
                  if (quizSearch.trim()) {
                    const term = quizSearch.trim().toLowerCase()
                    all = all.filter(q => (q.name||'').toLowerCase().includes(term))
                  }

                  if (all.length === 0) {
                    return (
                      <div className="text-center py-12 text-gray-500">
                        <div className="text-6xl mb-4">📝</div>
                        <div className="text-xl font-semibold mb-2">No quizzes created yet</div>
                        <p className="text-sm">Create and deploy a quiz from the Quiz Builder to see it listed here.</p>
                      </div>
                    )
                  }

                  const selected = all.find(q => q.id === selectedQuizId) || all[0]
                  if (!selectedQuizId && all.length) setSelectedQuizId(all[0].id)

                  // Build per-student summary: highest score and pass/fail
                  const studentSummaries = students.map(s => {
                    const attempts = getStudentAttempts(s.email, selected?.id)
                    const best = attempts.slice().sort((a,b)=> b.score - a.score)[0] || null
                    return {
                      id: s.id,
                      name: s.name,
                      email: s.email,
                      bestScore: best ? best.score : null,
                      bestPassed: best ? !!best.passed : null,
                      attemptsCount: attempts.length
                    }
                  }).sort((a,b)=> (b.bestScore||0) - (a.bestScore||0))

                  const allAttempts = []
                  if (selected) {
                  students.forEach(student => {
                    const attempts = getStudentAttempts(student.email, selected.id)
                      attempts.forEach(at => allAttempts.push({ ...at, studentName: student.name, studentEmail: student.email }))
                  })
                  allAttempts.sort((a,b) => new Date(b.timestamp) - new Date(a.timestamp))
                  }

                  return (
                    <>

                      {/* Selected Quiz Details */}
                      {selected && (
                        <div className="mt-6 p-6 bg-white rounded-xl border border-pink-200 shadow-sm">
                          <div className="mb-4">
                            <div className="flex items-center justify-between mb-2">
                              <h4 className="text-xl font-bold text-pink-700">{selected.name}</h4>
                              <div className="flex items-center gap-2">
                                <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                                  selected.activated 
                                    ? 'bg-green-100 text-green-700 border border-green-200' 
                                    : 'bg-gray-100 text-gray-700 border border-gray-200'
                                }`}>
                                  {selected.activated ? 'Active' : 'Ended'}
                                </span>
                                <span className="text-sm text-gray-500">
                                  {!selected.activated ? 
                                    (selected.deactivatedAt ? 
                                      (() => {
                                        try {
                                          const date = selected.deactivatedAt.toDate ? selected.deactivatedAt.toDate() : new Date(selected.deactivatedAt)
                                          return date.toLocaleDateString()
                                        } catch (e) {
                                          return 'Ended'
                                        }
                                      })() : 
                                    'Ended') : 
                                   selected.deployedAt ? 
                                     (() => {
                                       try {
                                         const date = selected.deployedAt.toDate ? selected.deployedAt.toDate() : new Date(selected.deployedAt)
                                         return date.toLocaleDateString()
                                       } catch (e) {
                                         return 'Invalid Date'
                                       }
                                     })() : 
                                   selected.archivedAt ? 
                                     (() => {
                                       try {
                                         const date = selected.archivedAt.toDate ? selected.archivedAt.toDate() : new Date(selected.archivedAt)
                                         return date.toLocaleDateString()
                                       } catch (e) {
                                         return 'Invalid Date'
                                       }
                                     })() : 
                                   'No Date'}
                                </span>
                              </div>
                            </div>
                            <p className="text-gray-600 text-sm">Click on a student to view their quiz:</p>
                          </div>

                          {/* Layout: Questions first, Student Results below */}
                          <div className="mt-4 space-y-6">
                            {/* Questions with Answer Keys */}
                            <div>
                              <div className="text-sm font-semibold text-pink-700 mb-4">Questions and Answer Keys</div>
                              <div className="space-y-4 max-h-96 overflow-y-auto">
                                {(selected?.questions || []).map((q, idx) => {
                                  const isMc = q.type === 'mc'
                                  const correctIdx = isMc ? (q.correctIndex ?? 0) : null
                                  const correctIndexes = isMc ? (q.correctIndexes || [correctIdx]) : []
                                  const hasMultipleCorrect = correctIndexes.length > 1
                                  return (
                                    <div key={q.id} className="bg-pink-50 rounded-lg p-4 border border-pink-200">
                                      <div className="text-base font-semibold text-pink-700 mb-3">Q{idx+1}. {q.question || q.text || ''}</div>
                                      <div className="space-y-2">
                                        {isMc ? (
                                          (q.options || []).map((opt, i) => {
                                            const isCorrect = correctIndexes.includes(i)
                                            return (
                                              <div key={i} className={`flex items-center gap-2 ${
                                                isCorrect ? 'text-green-700 font-semibold' : 'text-gray-700'
                                              }`}>
                                                <input 
                                                  type={hasMultipleCorrect ? "checkbox" : "radio"}
                                                  checked={isCorrect}
                                                  readOnly
                                                  className="w-4 h-4"
                                                />
                                                <span className="font-medium">{String.fromCharCode(65+i)}.</span>
                                                <span>{opt}</span>
                                              </div>
                                            )
                                          })
                                        ) : (
                                          <div className="text-green-700 font-semibold bg-green-50 p-2 rounded border border-green-200">
                                            Answer: {q.answerKey || ''}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  )
                                })}
                                {!(selected?.questions || []).length && (
                                  <div className="text-sm text-gray-500 text-center py-8">No questions found.</div>
                                )}
                              </div>
                            </div>

                            {/* Student Results under Questions & Answer Keys (below) */}
                            <div>
                              {/* Single button to view results */}
                              <div className="mb-4 w-full">
                                <button onClick={() => setShowResultsList(v => !v)} className="w-full px-4 py-3 text-lg font-bold rounded-md bg-pink-600 text-white hover:bg-pink-700">
                                  View Student Results
                                </button>
                              </div>

                              {showResultsList && (
                                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/50">
                                  <div className="bg-white rounded-xl w-full max-w-4xl shadow-2xl">
                                    <div className="p-4 border-b flex items-center justify-between gap-3">
                                      <div className="flex flex-col gap-1">
                                        <h4 className="text-xl font-bold text-pink-700">Student Results</h4>
                                        <div className="flex flex-col text-sm text-gray-600">
                                          <div>Students who took the Quiz: <span className="font-semibold text-gray-700">{studentSummaries.filter(s => s.attemptsCount > 0).length}</span></div>
                                          <div>Total Attempts: <span className="font-semibold text-gray-700">{studentSummaries.reduce((sum, s) => sum + s.attemptsCount, 0)}</span></div>
                                    </div>
                                  </div>
                                      <button onClick={() => setShowResultsList(false)} className="text-gray-500 hover:text-gray-700 text-2xl">×</button>
                                    </div>
                                    <div className="p-4">
                                      {/* Compact header stats moved next to title */}
                              <div className="bg-pink-100 rounded-t-xl p-3">
                                <div className="grid grid-cols-4 gap-4 text-xs font-semibold text-pink-700 text-center">
                                  <div>Student ID</div>
                                  <div>Student Name</div>
                                          <div>Attempts</div>
                                          <div>Best Score</div>
                                </div>
                              </div>
                                      <div className="bg-white rounded-b-xl border border-t-0 border-pink-200 h-60 overflow-y-auto">
                                {studentSummaries.length === 0 ? (
                                  <div className="text-center py-8 text-gray-500">No students in this class</div>
                                ) : (
                                  <div className="divide-y divide-pink-100">
                                            {studentSummaries.map((s) => (
                                      <button
                                        key={s.id}
                                                onClick={() => { setSelectedStudentEmail(s.email); setSelectedAttemptId(null); setShowStudentQuizModal(true); setShowResultsList(false) }}
                                        className="w-full p-3 text-left hover:bg-pink-50 transition-colors"
                                      >
                                        <div className="grid grid-cols-4 gap-4 items-center text-center">
                                          <div className="text-gray-500 font-medium">{s.id}</div>
                                          <div className="text-pink-700 font-medium">{formatLeaderboardName(s)}</div>
                                          <div className="text-gray-600">{s.attemptsCount}</div>
                                                  <div className={`font-semibold ${s.bestPassed ? 'text-green-600' : s.bestScore !== null ? 'text-red-600' : 'text-gray-800'}`}>{s.bestScore !== null ? `${s.bestScore} / 100` : '—'}</div>
                                        </div>
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                              </div>
                                              )}
                                            </div>
                                          </div>

                          {/* Attempts for selected student - fully removed per request */}
                          {selectedStudentEmail && null}

                          {/* Removed global recent attempts list per request */}
                        </div>
                      )}
                    </>
                  )
                })()}
              </div>
              </div>
            </div>
          )}

          {/* Goals Tab */}
          {activeTab === 'goals' && (
            <div className="bg-white rounded-lg shadow-lg overflow-x-hidden mt-2 md:mt-3 lg:mt-0">
              <div className="p-6 border-b border-gray-200">
                <div>
                <h3 className="text-xl font-semibold text-pink-700">🎯 Class Goals & Badges</h3>
                <p className="text-gray-600 mt-1">Set goals and give incentives and rewards to your students</p>
                </div>
              </div>
              <div className="p-6 space-y-6">
                {/* Add Badge and Add Incentive - Side by Side */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Add Badge */}
                <section id="badge-editing-form" className="p-4 rounded-lg border bg-pink-50">
                    <h4 className="text-pink-700 font-semibold mb-3 flex items-center gap-2">
                      🏅 Add Badges (Predefined or Custom)
                    </h4>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-sm font-medium text-pink-700 mb-1">Choose Badge to Activate:</label>
                      <select 
                        value={selectedBadgeType} 
                        onChange={(e) => setSelectedBadgeType(e.target.value)}
                        className="w-full px-3 py-2 border border-pink-200 rounded-md bg-white"
                      >
                        <option value="early-bird">🌅 Early Bird</option>
                        <option value="quiz-master">🎓 Quiz Master</option>
                        <option value="quillbot">✍️ Quillbot</option>
                        <option value="perfect-attendance">📅 Perfect Attendance</option>
                        <option value="speed-demon">🚀 Speed Demon</option>
                        <option value="team-player">🤝 Team Player</option>
                        <option value="innovator">💡 Innovator</option>
                        <option value="bookworm">📚 Bookworm</option>
                        <option value="focused">🎯 Focused</option>
                        <option value="rising-star">⭐ Rising Star</option>
                        <option value="streak-master">🔥 Streak Master</option>
                        <option value="consistency-king">🎖️ Consistency King</option>
                        <option value="custom">Custom Badge</option>
                    </select>
                </div>
                    
                    {/* Custom Badge Input Fields - shown when custom is selected */}
                    {selectedBadgeType === 'custom' && (
                      <div className="p-4 border-2 border-dashed border-pink-300 rounded-lg bg-pink-50/50">
                        <div className="space-y-3">
                          <div>
                            <label className="block text-sm font-medium text-pink-700 mb-1">Title:</label>
                            <input 
                              type="text" 
                              value={customBadgeTitle}
                              onChange={(e) => setCustomBadgeTitle(e.target.value)}
                              placeholder="e.g. Consistent Achiever"
                              className="w-full px-3 py-2 border border-pink-200 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-pink-500 focus:border-transparent"
                            />
              </div>
                          <div>
                            <label className="block text-sm font-medium text-pink-700 mb-1">Points Required:</label>
                            <input 
                              type="number" 
                              value={customBadgePoints}
                              onChange={(e) => setCustomBadgePoints(e.target.value)}
                              placeholder="e.g. 10"
                              className="w-full px-3 py-2 border border-pink-200 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-pink-500 focus:border-transparent"
                            />
                      </div>
                  </div>
                      </div>
                    )}
                    
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={() => {
                          if (editingBadgeId) {
                            const newTitle = (customBadgeTitle || '').trim()
                            if (!newTitle) { alert('Please enter a badge title'); return }
                            const existingCustomBadges = getCustomBadges()
                            const duplicate = existingCustomBadges.some(b => b.id !== editingBadgeId && (b?.title || '').trim().toLowerCase() === newTitle.toLowerCase())
                            if (duplicate) { alert('A custom badge with this title already exists. Please use a different name.'); return }
                            
                            // Update the badge in Firestore
                            const currentBadges = cls.badges || []
                            const updatedBadges = currentBadges.map(badge => 
                              badge.id === editingBadgeId 
                                ? { ...badge, title: newTitle, points: Number(customBadgePoints) }
                                : badge
                            )
                            updateClass(cls.id, { badges: updatedBadges })
                            onUpdateClass({ ...cls, badges: updatedBadges })
                            displayToast(`Badge "${newTitle}" updated successfully!`)
                            
                            setEditingBadgeId(null)
                            setCustomBadgeTitle('')
                            setCustomBadgePoints('')
                          } else {
                            handleActivateBadge()
                          }
                        }}
                        className="flex-1 px-4 py-2 bg-pink-600 text-white rounded-md hover:bg-pink-700 font-semibold"
                      >
                        {editingBadgeId ? 'Save Changes' : 'Activate Badge'}
                      </button>
                      {editingBadgeId && (
                        <button onClick={() => { setEditingBadgeId(null); setCustomBadgeTitle(''); setCustomBadgePoints('') }} className="px-4 py-2 rounded-md bg-gray-100 text-gray-700 hover:bg-gray-200 font-semibold">Cancel</button>
                      )}
                    </div>
                  </div>
                </section>

                  {/* Add Incentive / Reward Goal */}
                  <section id="goals-editing-form" className="p-4 rounded-lg border bg-pink-50">
                    <h4 className="text-pink-700 font-semibold mb-3 flex items-center gap-2">
                      🎁 Add Incentive / Reward Goal
                    </h4>
                    <div className="space-y-3">
                      <div>
                        <label className="block text-sm font-medium text-pink-700 mb-1">Incentive Title:</label>
                        <input 
                          type="text" 
                          value={incentiveTitle}
                          onChange={(e) => setIncentiveTitle(e.target.value)}
                          placeholder="e.g. Free Quiz Pass"
                          className="w-full px-3 py-2 border border-pink-200 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-pink-500 focus:border-transparent"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-pink-700 mb-1">Badges Needed:</label>
                        <select 
                          value={badgesNeeded} 
                          onChange={(e) => setBadgesNeeded(parseInt(e.target.value))}
                          className="w-full px-3 py-2 border border-pink-200 rounded-md bg-white"
                        >
                          <option value={1}>1 Badge</option>
                          <option value={2}>2 Badges</option>
                          <option value={3}>3 Badges</option>
                          <option value={4}>4 Badges</option>
                          <option value={5}>5 Badges</option>
                          <option value={6}>6 Badges</option>
                          <option value={7}>7 Badges</option>
                          <option value={8}>8 Badges</option>
                          <option value={9}>9 Badges</option>
                          <option value={10}>10 Badges</option>
                        </select>
                      </div>
                      <div className="flex items-center gap-2">
                        <button 
                          onClick={handleAddIncentive}
                          className="flex-1 px-4 py-2 bg-pink-600 text-white rounded-md hover:bg-pink-700 font-semibold"
                        >
                          {editingIncentiveId ? 'Save Changes' : 'Add Goal'}
                        </button>
                        {editingIncentiveId && (
                          <button onClick={() => { setEditingIncentiveId(null); setIncentiveTitle(''); setBadgesNeeded(1) }} className="px-4 py-2 rounded-md bg-gray-100 text-gray-700 hover:bg-gray-200 font-semibold">Cancel</button>
                        )}
                      </div>
                    </div>
                </section>
                </div>

                {/* Goals Section (top of badges on all screens) */}
                <section className="p-4 rounded-lg border bg-white">
                  <h4 className="text-pink-700 font-semibold mb-3">Goals</h4>
                  <div className="space-y-3">
                    {getGoals().length === 0 && (
                      <div className="text-sm text-gray-500">No goals yet. Add an incentive above to create one.</div>
                    )}
                    {getGoals().map(incentive => {
                      const redemptions = getGoalRedemptions?.(cls.id, incentive.id) || [];
                      return (
                        <div key={incentive.id} className={`p-3 rounded-lg border ${incentive.active !== false ? 'bg-green-50 border-green-200' : 'bg-pink-50 border-pink-200'} w-full`}>
                          <div className="flex w-full">
                            {/* Desktop/Tablet: flex-row, Mobile: flex-col */}
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between w-full">
                              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 w-full">
                                {/* Icon only on desktop/tablet */}
                                <span className="hidden sm:inline text-2xl">🏆</span>
                                <div className="flex-1">
                                  <div className="font-medium text-pink-700 text-base mb-0.5 text-left">{incentive.title}</div>
                                  <div className="text-sm text-gray-600 text-left">
                                    {(() => {
                                      const m = /Earn\s+(\d+)\s+badge/i.exec(incentive.description || '')
                                      const badgesNeeded = m && m[1] ? parseInt(m[1], 10) : 1
                                      return `Earn ${badgesNeeded} badge${badgesNeeded > 1 ? 's' : ''} to receive this incentive`
                                    })()}
                                  </div>
                                  {redemptions.length > 0 && (
                                    <button
                                      className="mt-1 text-xs text-pink-600 hover:text-pink-700 font-semibold text-left"
                                      onClick={(e)=>{
                                        e.stopPropagation();
                                        const el = document.getElementById(`redemptions-${incentive.id}`)
                                        if (el) el.classList.toggle('hidden')
                                      }}
                                    >
                                      View redemptions ({redemptions.length})
                                    </button>
                                  )}
                                </div>
                              </div>
                              {/* Action buttons: row on desktop/tablet, row at bottom on mobile */}
                              <div className="flex flex-row gap-2 mt-2 sm:mt-0 w-full sm:w-auto justify-center sm:justify-end items-center">
                                {/* Removed 🏅 icon as requested */}
                                <button
                                  onClick={() => { 
                                    setEditingIncentiveId(incentive.id); 
                                    setIncentiveTitle(incentive.title); 
                                    const m = /Earn\s+(\d+)\s+badge/i.exec(incentive.description || '')
                                    const badgesNeeded = m && m[1] ? parseInt(m[1], 10) : 1
                                    setBadgesNeeded(badgesNeeded);
                                    document.getElementById('goals-editing-form')?.scrollIntoView({ behavior: 'smooth' });
                                  }}
                                  className="px-3 py-1 text-xs rounded font-semibold bg-white border border-pink-200 text-pink-700 hover:bg-pink-50 min-w-[70px]"
                                >
                                  Edit
                                </button>
                                <button
                                  onClick={() => toggleIncentiveActive(incentive.id)}
                                  className={`px-3 py-1 text-xs rounded font-semibold min-w-[90px] ${
                                    incentive.active !== false
                                      ? 'bg-red-100 text-red-700 hover:bg-red-200'
                                      : 'bg-green-100 text-green-700 hover:bg-green-200'
                                  }`}
                                >
                                  {incentive.active !== false ? 'Deactivate' : 'Activate'}
                                </button>
                                <button
                                  onClick={() => deleteIncentive(incentive.id)}
                                  className="px-3 py-1 text-xs rounded font-semibold bg-gray-100 text-gray-700 hover:bg-gray-200 min-w-[70px]"
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          </div>
                          <div id={`redemptions-${incentive.id}`} className="hidden mt-3 border-t border-pink-100 pt-2">
                            {redemptions.length === 0 ? (
                              <div className="text-xs text-gray-500">No redemptions yet.</div>
                            ) : (
                              <ul className="space-y-1">
                                {redemptions.map((r, idx) => (
                                  <li key={idx} className="flex items-center justify-between text-sm">
                                    <div className="flex items-center gap-2">
                                      <span className="text-lg">🎖️</span>
                                      <span className="font-medium text-gray-800">{r.name || r.email || r.studentId}</span>
                                    </div>
                                    <div className="text-xs text-gray-500">Spent {r.badgesSpent} badge{r.badgesSpent > 1 ? 's' : ''} • {new Date(r.at).toLocaleString()}</div>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Badges Section - Single Column */}
                <div className="grid grid-cols-1 gap-3 lg:gap-4 xl:gap-6">
                  {/* Custom Badges */}
                  <section className="order-2 lg:order-2 xl:order-2 p-3 lg:p-4 rounded-lg border bg-white text-sm">
                    <h4 className="text-pink-700 font-semibold mb-2 lg:mb-3 text-sm lg:text-base">Custom Badges</h4>
                    <div className="grid grid-cols-1 gap-2 lg:gap-3">
                        {getCustomBadges().map(badge => (
                        <div key={badge.id} className={`p-2.5 lg:p-3 rounded-lg border transition-all duration-300 ${getActivatedBadges().has(badge.id) ? 'bg-green-50 border-green-200' : 'bg-pink-50 border-pink-200'}`}>
                          {/* Large Desktop Layout (1280px+): All buttons in one row on the right */}
                          <div className="hidden xl:flex xl:items-center xl:gap-2 xl:min-h-[90px]">
                            <span className="text-2xl">🏅</span>
                            <div className="flex-1">
                              <div className="font-medium text-pink-700">{badge.title}</div>
                              <div className="text-sm text-gray-600">Requires {badge.points} points</div>
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                                <button
                                  onClick={() => { 
                                    setEditingBadgeId(badge.id); 
                                    setSelectedBadgeType('custom'); 
                                    setCustomBadgeTitle(badge.title); 
                                    setCustomBadgePoints(String(badge.points || 0));
                                    document.getElementById('badge-editing-form')?.scrollIntoView({ behavior: 'smooth' });
                                  }}
                                className="px-2 py-1 text-xs bg-white border border-pink-200 text-pink-700 rounded hover:bg-pink-50 font-semibold whitespace-nowrap"
                                >
                                  Edit
                                </button>
                              {getActivatedBadges().has(badge.id) ? (
                                  <button
                                    onClick={() => handleDeactivateBadge(badge.id)}
                                  className="px-2 py-1 text-xs bg-red-100 text-red-700 rounded hover:bg-red-200 font-semibold whitespace-nowrap"
                                  >
                                    Deactivate
                                  </button>
                                ) : (
                                  <button
                                    onClick={() => handleActivateExistingBadge(badge.id)}
                                  className="px-2 py-1 text-xs bg-green-100 text-green-700 rounded hover:bg-green-200 font-semibold whitespace-nowrap"
                                  >
                                    Activate
                                  </button>
                                )}
                                <button
                                  onClick={() => deleteCustomBadge(badge.id)}
                                className="px-2 py-1 text-xs bg-gray-100 text-gray-700 rounded hover:bg-gray-200 font-semibold whitespace-nowrap"
                                >
                                  Delete
                                </button>
                              </div>
                          </div>

                          {/* Mid-sized screens (768px-1280px): All buttons in one row on the right */}
                          <div className="hidden md:flex xl:hidden md:items-center md:gap-2 md:min-h-[80px] lg:min-h-[90px]">
                            <span className="text-lg lg:text-xl">🏅</span>
                            <div className="flex-1">
                              <div className="font-medium text-pink-700 text-sm lg:text-base">{badge.title}</div>
                              <div className="text-xs lg:text-sm text-gray-600">Requires {badge.points} points</div>
                            </div>
                            <div className="flex items-center gap-1.5 lg:gap-2 flex-shrink-0">
                              <button
                                onClick={() => { 
                                  setEditingBadgeId(badge.id); 
                                  setSelectedBadgeType('custom'); 
                                  setCustomBadgeTitle(badge.title); 
                                  setCustomBadgePoints(String(badge.points || 0));
                                  document.getElementById('badge-editing-form')?.scrollIntoView({ behavior: 'smooth' });
                                }}
                                className="px-2 py-1 text-xs bg-white border border-pink-200 text-pink-700 rounded hover:bg-pink-50 font-semibold whitespace-nowrap"
                              >
                                Edit
                              </button>
                              {getActivatedBadges().has(badge.id) ? (
                                  <button
                                    onClick={() => handleDeactivateBadge(badge.id)}
                                  className="px-2 py-1 text-xs bg-red-100 text-red-700 rounded hover:bg-red-200 font-semibold whitespace-nowrap"
                                  >
                                    Deactivate
                                  </button>
                                ) : (
                                  <button
                                    onClick={() => handleActivateExistingBadge(badge.id)}
                                  className="px-2 py-1 text-xs bg-green-100 text-green-700 rounded hover:bg-green-200 font-semibold whitespace-nowrap"
                                  >
                                    Activate
                                  </button>
                                )}
                                <button
                                  onClick={() => deleteCustomBadge(badge.id)}
                                className="px-2 py-1 text-xs bg-gray-100 text-gray-700 rounded hover:bg-gray-200 font-semibold whitespace-nowrap"
                                >
                                  Delete
                                </button>
                              </div>
                          </div>

                          {/* Mobile Layout: All buttons in one row below content */}
                          <div className="md:hidden">
                            <div className="flex items-center gap-2 mb-3">
                              <span className="text-xl">🏅</span>
                              <div>
                                <div className="font-medium text-pink-700">{badge.title}</div>
                              <div className="text-sm text-gray-600">Requires {badge.points} points</div>
                              </div>
                            </div>
                            {/* Mobile Action Bar - Rectangular buttons below content */}
                            <div className="flex items-center justify-center gap-2 mt-3 pt-3 border-t border-pink-100">
                              <button
                                onClick={() => { 
                                  setEditingBadgeId(badge.id); 
                                  setSelectedBadgeType('custom'); 
                                  setCustomBadgeTitle(badge.title); 
                                  setCustomBadgePoints(String(badge.points || 0));
                                  document.getElementById('badge-editing-form')?.scrollIntoView({ behavior: 'smooth' });
                                }}
                                className="flex-1 px-3 py-2 text-xs bg-white border border-pink-200 text-pink-700 rounded-lg hover:bg-pink-50 font-semibold shadow-sm whitespace-nowrap"
                              >
                                Edit
                              </button>
                              {getActivatedBadges().has(badge.id) ? (
                                <button
                                  onClick={() => handleDeactivateBadge(badge.id)}
                                  className="flex-1 px-3 py-2 text-xs bg-red-100 text-red-700 rounded-lg hover:bg-red-200 font-semibold shadow-sm whitespace-nowrap"
                                >
                                  Deactivate
                                </button>
                              ) : (
                                <button
                                  onClick={() => handleActivateExistingBadge(badge.id)}
                                  className="flex-1 px-3 py-2 text-xs bg-green-100 text-green-700 rounded-lg hover:bg-green-200 font-semibold shadow-sm whitespace-nowrap"
                                >
                                  Activate
                                </button>
                              )}
                              <button
                                onClick={() => deleteCustomBadge(badge.id)}
                                className="flex-1 px-3 py-2 text-xs bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 font-semibold shadow-sm whitespace-nowrap"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                  {/* Predefined Badges */}
                  <section className="order-1 lg:order-1 xl:order-1 p-3 lg:p-4 rounded-lg border bg-white text-sm">
                    <h4 className="text-pink-700 font-semibold mb-2 lg:mb-3 text-sm lg:text-base">Predefined Badges</h4>
                    <div className="grid grid-cols-1 gap-2 lg:gap-3">
                    <div className={`p-2.5 lg:p-3 rounded-lg border flex items-center transition-all duration-300 min-h-[80px] lg:min-h-[90px] ${getActivatedBadges().has('early-bird') ? 'bg-green-50 border-green-200' : 'bg-pink-50 border-pink-200'}`}>
                      <div className="flex items-center gap-2">
                        <span className="text-lg lg:text-xl xl:text-2xl">🌅</span>
                            <div>
                          <div className="font-medium text-pink-700 flex items-center gap-2 text-sm lg:text-base">
                            Early Bird
                            {getActivatedBadges().has('early-bird') && (
                              <button 
                                onClick={() => handleDeactivateBadge('early-bird')}
                                className="px-2 py-1 text-xs bg-red-100 text-red-700 rounded hover:bg-red-200 font-semibold"
                              >
                                Deactivate
                              </button>
                            )}
                            </div>
                          <div className="text-xs lg:text-sm text-gray-600">Present and on time in current session</div>
              </div>
                      </div>
                  </div>
                    
                    <div className={`p-2.5 lg:p-3 rounded-lg border flex items-center transition-all duration-300 min-h-[80px] lg:min-h-[90px] ${getActivatedBadges().has('quiz-master') ? 'bg-green-50 border-green-200' : 'bg-pink-50 border-pink-200'}`}>
                      <div className="flex items-center gap-2">
                        <span className="text-lg lg:text-xl xl:text-2xl">🎓</span>
                                <div>
                          <div className="font-medium text-pink-700 flex items-center gap-2 text-sm lg:text-base">
                            Quiz Master
                            {getActivatedBadges().has('quiz-master') && (
                              <button 
                                onClick={() => handleDeactivateBadge('quiz-master')}
                                className="px-2 py-1 text-xs bg-red-100 text-red-700 rounded hover:bg-red-200 font-semibold"
                              >
                                Deactivate
                              </button>
                            )}
                                </div>
                          <div className="text-xs lg:text-sm text-gray-600">Get perfect score on first attempt</div>
                        </div>
                      </div>
                    </div>
                    
                    <div className={`p-2.5 lg:p-3 rounded-lg border flex items-center transition-all duration-300 min-h-[80px] lg:min-h-[90px] ${getActivatedBadges().has('quillbot') ? 'bg-green-50 border-green-200' : 'bg-pink-50 border-pink-200'}`}>
                      <div className="flex items-center gap-2">
                        <span className="text-lg lg:text-xl xl:text-2xl">✍️</span>
                            <div>
                          <div className="font-medium text-pink-700 flex items-center gap-2">
                            Quillbot
                            {getActivatedBadges().has('quillbot') && (
                              <button 
                                onClick={() => handleDeactivateBadge('quillbot')}
                                className="px-2 py-1 text-xs bg-red-100 text-red-700 rounded hover:bg-red-200 font-semibold"
                              >
                                Deactivate
                              </button>
                              )}
                            </div>
                          <div className="text-sm text-gray-600">Get 95%+ AI score on first attempt</div>
                          </div>
                      </div>
                    </div>
                    
                    <div className={`p-2.5 lg:p-3 rounded-lg border flex items-center transition-all duration-300 min-h-[80px] lg:min-h-[90px] ${getActivatedBadges().has('perfect-attendance') ? 'bg-green-50 border-green-200' : 'bg-pink-50 border-pink-200'}`}>
                      <div className="flex items-center gap-2 md:gap-3">
                        <span className="text-xl md:text-2xl">📅</span>
                                <div>
                          <div className="font-medium text-pink-700 flex items-center gap-2">
                            Perfect Attendance
                            {getActivatedBadges().has('perfect-attendance') && (
                              <button 
                                onClick={() => handleDeactivateBadge('perfect-attendance')}
                                className="px-2 py-1 text-xs bg-red-100 text-red-700 rounded hover:bg-red-200 font-semibold"
                              >
                                Deactivate
                              </button>
                          )}
                        </div>
                          <div className="text-sm text-gray-600">Attend all sessions in a week</div>
                        </div>
                      </div>
                    </div>

                    <div className={`p-2.5 lg:p-3 rounded-lg border flex items-center transition-all duration-300 min-h-[80px] lg:min-h-[90px] ${getActivatedBadges().has('speed-demon') ? 'bg-green-50 border-green-200' : 'bg-pink-50 border-pink-200'}`}>
                      <div className="flex items-center gap-2 md:gap-3">
                        <span className="text-xl md:text-2xl">🚀</span>
                        <div>
                          <div className="font-medium text-pink-700 flex items-center gap-2">
                            Speed Demon
                            {getActivatedBadges().has('speed-demon') && (
                              <button 
                                onClick={() => handleDeactivateBadge('speed-demon')}
                                className="px-2 py-1 text-xs bg-red-100 text-red-700 rounded hover:bg-red-200 font-semibold"
                              >
                                Deactivate
                              </button>
                              )}
                            </div>
                          <div className="text-sm text-gray-600">Complete 20+ quizzes with 80%+ score</div>
                          </div>
                      </div>
                    </div>

                    <div className={`p-2.5 lg:p-3 rounded-lg border flex items-center transition-all duration-300 min-h-[80px] lg:min-h-[90px] ${getActivatedBadges().has('team-player') ? 'bg-green-50 border-green-200' : 'bg-pink-50 border-pink-200'}`}>
                      <div className="flex items-center gap-2 md:gap-3">
                        <span className="text-xl md:text-2xl">🤝</span>
                        <div>
                          <div className="font-medium text-pink-700 flex items-center gap-2">
                            Team Player
                            {getActivatedBadges().has('team-player') && (
                              <button 
                                onClick={() => handleDeactivateBadge('team-player')}
                                className="px-2 py-1 text-xs bg-red-100 text-red-700 rounded hover:bg-red-200 font-semibold"
                              >
                                Deactivate
                              </button>
                          )}
                        </div>
                          <div className="text-sm text-gray-600">Attempt 30+ quizzes total</div>
                        </div>
                      </div>
                    </div>

                    <div className={`p-2.5 lg:p-3 rounded-lg border flex items-center transition-all duration-300 min-h-[80px] lg:min-h-[90px] ${getActivatedBadges().has('innovator') ? 'bg-green-50 border-green-200' : 'bg-pink-50 border-pink-200'}`}>
                      <div className="flex items-center gap-2 md:gap-3">
                        <span className="text-xl md:text-2xl">💡</span>
                        <div>
                          <div className="font-medium text-pink-700 flex items-center gap-2">
                            Innovator
                            {getActivatedBadges().has('innovator') && (
                              <button 
                                onClick={() => handleDeactivateBadge('innovator')}
                                className="px-2 py-1 text-xs bg-red-100 text-red-700 rounded hover:bg-red-200 font-semibold"
                              >
                                Deactivate
                              </button>
                            )}
                          </div>
                          <div className="text-sm text-gray-600">Get 90%+ on 15+ different quizzes</div>
                        </div>
                      </div>
                    </div>

                    <div className={`p-2.5 lg:p-3 rounded-lg border flex items-center transition-all duration-300 min-h-[80px] lg:min-h-[90px] ${getActivatedBadges().has('bookworm') ? 'bg-green-50 border-green-200' : 'bg-pink-50 border-pink-200'}`}>
                      <div className="flex items-center gap-2 md:gap-3">
                        <span className="text-xl md:text-2xl">📚</span>
                        <div>
                          <div className="font-medium text-pink-700 flex items-center gap-2">
                            Bookworm
                            {getActivatedBadges().has('bookworm') && (
                              <button 
                                onClick={() => handleDeactivateBadge('bookworm')}
                                className="px-2 py-1 text-xs bg-red-100 text-red-700 rounded hover:bg-red-200 font-semibold"
                              >
                                Deactivate
                              </button>
                            )}
                          </div>
                          <div className="text-sm text-gray-600">Complete 25+ quizzes with 70%+ score</div>
                        </div>
                      </div>
                    </div>

                    <div className={`p-2.5 lg:p-3 rounded-lg border flex items-center transition-all duration-300 min-h-[80px] lg:min-h-[90px] ${getActivatedBadges().has('focused') ? 'bg-green-50 border-green-200' : 'bg-pink-50 border-pink-200'}`}>
                      <div className="flex items-center gap-2 md:gap-3">
                        <span className="text-xl md:text-2xl">🎯</span>
                        <div>
                          <div className="font-medium text-pink-700 flex items-center gap-2">
                            Focused
                            {getActivatedBadges().has('focused') && (
                              <button 
                                onClick={() => handleDeactivateBadge('focused')}
                                className="px-2 py-1 text-xs bg-red-100 text-red-700 rounded hover:bg-red-200 font-semibold"
                              >
                                Deactivate
                              </button>
                            )}
                          </div>
                          <div className="text-sm text-gray-600">Get 85%+ on first attempt of 10+ quizzes</div>
                        </div>
                      </div>
                    </div>

                    <div className={`p-2.5 lg:p-3 rounded-lg border flex items-center transition-all duration-300 min-h-[80px] lg:min-h-[90px] ${getActivatedBadges().has('rising-star') ? 'bg-green-50 border-green-200' : 'bg-pink-50 border-pink-200'}`}>
                      <div className="flex items-center gap-2 md:gap-3">
                        <span className="text-xl md:text-2xl">⭐</span>
                        <div>
                          <div className="font-medium text-pink-700 flex items-center gap-2">
                            Rising Star
                            {getActivatedBadges().has('rising-star') && (
                              <button 
                                onClick={() => handleDeactivateBadge('rising-star')}
                                className="px-2 py-1 text-xs bg-red-100 text-red-700 rounded hover:bg-red-200 font-semibold"
                              >
                                Deactivate
                              </button>
                            )}
                          </div>
                          <div className="text-sm text-gray-600">Improve score by 20% on 5+ retakes</div>
                        </div>
                      </div>
                    </div>

                    <div className={`p-2.5 lg:p-3 rounded-lg border flex items-center transition-all duration-300 min-h-[80px] lg:min-h-[90px] ${getActivatedBadges().has('streak-master') ? 'bg-green-50 border-green-200' : 'bg-pink-50 border-pink-200'}`}>
                      <div className="flex items-center gap-2 md:gap-3">
                        <span className="text-xl md:text-2xl">🔥</span>
                        <div>
                          <div className="font-medium text-pink-700 flex items-center gap-2">
                            Streak Master
                            {getActivatedBadges().has('streak-master') && (
                              <button 
                                onClick={() => handleDeactivateBadge('streak-master')}
                                className="px-2 py-1 text-xs bg-red-100 text-red-700 rounded hover:bg-red-200 font-semibold"
                              >
                                Deactivate
                              </button>
                            )}
                          </div>
                          <div className="text-sm text-gray-600">Complete 8+ quizzes in a row</div>
                        </div>
                      </div>
                    </div>

                    <div className={`p-2.5 lg:p-3 rounded-lg border flex items-center transition-all duration-300 min-h-[80px] lg:min-h-[90px] ${getActivatedBadges().has('consistency-king') ? 'bg-green-50 border-green-200' : 'bg-pink-50 border-pink-200'}`}>
                      <div className="flex items-center gap-2 md:gap-3">
                        <span className="text-xl md:text-2xl">🎖️</span>
                        <div>
                          <div className="font-medium text-pink-700 flex items-center gap-2">
                            Consistency King
                            {getActivatedBadges().has('consistency-king') && (
                              <button 
                                onClick={() => handleDeactivateBadge('consistency-king')}
                                className="px-2 py-1 text-xs bg-red-100 text-red-700 rounded hover:bg-red-200 font-semibold"
                              >
                                Deactivate
                              </button>
                            )}
                          </div>
                          <div className="text-sm text-gray-600">Score 75%+ on 20+ quizzes</div>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
                  {/* Custom Badges section removed here to prevent duplication. Now only appears above Predefined Badges. */}
                        </div>
                      </div>
                    </div>
          )}

          {/* Manage Class Tab */}
          {activeTab === 'manage' && (
            <div className="bg-white rounded-lg shadow-lg mt-2 md:mt-3 lg:mt-0">
              <div className="p-4 md:p-6 border-b border-gray-200 pt-6 md:pt-6">
                <h3 className="text-xl font-semibold text-pink-700">👥 Manage Class</h3>
                <p className="text-gray-600 mt-1">Edit class details and manage students</p>
              </div>
              
              <div className="p-4 md:p-6">
                <div className="space-y-6">
                  {/* Class Details Section */}
                  <div>
                    <h4 className="text-lg font-semibold text-pink-700 mb-4">Class Details</h4>
                    <div className="grid grid-cols-1 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-pink-700 mb-1">Class Name</label>
                      <input 
                        value={draftName}
                        onChange={e => setDraftName(e.target.value)}
                        className="w-full px-3 py-2 border border-pink-200 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-pink-500" 
                        placeholder="Enter class name"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-pink-700 mb-1">Sessions</label>
                      <div className="space-y-2">
                        {draftSessions.map(s => (
                            <div key={s.id} className="flex flex-col gap-2">
                              <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2">
                                <select value={s.day} onChange={e => updateDraftSession(s.id, 'day', e.target.value)} className="w-full h-10 px-2 py-2 border border-pink-200 rounded-md bg-white text-sm">
                              <option>Monday</option>
                              <option>Tuesday</option>
                              <option>Wednesday</option>
                              <option>Thursday</option>
                              <option>Friday</option>
                              <option>Saturday</option>
                              <option>Sunday</option>
                            </select>
                                <input type="time" value={s.startTime || ''} onChange={e => updateDraftSession(s.id, 'startTime', e.target.value)} className="w-full h-10 px-2 py-2 border border-pink-200 rounded-md bg-white text-sm" />
                                <span className="self-center md:self-center text-gray-500 text-[10px] md:text-sm">to</span>
                                <input type="time" value={s.endTime || ''} onChange={e => updateDraftSession(s.id, 'endTime', e.target.value)} className="w-full h-10 px-2 py-2 border border-pink-200 rounded-md bg-white text-sm" />
                                <button type="button" onClick={() => removeDraftSession(s.id)} className="w-full h-10 px-3 py-2 bg-red-100 text-red-700 rounded-md hover:bg-red-200 text-sm whitespace-nowrap">Remove</button>
                              </div>
              </div>
            ))}
                        <button type="button" onClick={addDraftSession} className="px-6 py-2 bg-white border border-pink-200 rounded-md hover:bg-pink-50 text-sm w-full">+ Add session</button>
                      </div>
                    </div>
                  </div>
                  <div className="mt-4">
                      <button onClick={saveClassDetails} disabled={savingClass} className="px-6 py-3 bg-pink-600 text-white rounded-lg hover:bg-pink-700 font-medium min-h-[48px] shadow transition-colors w-full">
                      {savingClass ? 'Saving…' : 'Save Class Details'}
                    </button>
                  </div>
                </div>

                  {/* Current Students Section */}
                  <div>
                    <div className="mb-3 gap-2 flex flex-col sm:flex-row sm:items-center sm:justify-between">
                      <h4 className="text-lg font-semibold text-pink-700">Current Students ({students.length})</h4>
                      {/* Controls on sm and up: right side, search + add side by side */}
                      <div className="hidden sm:flex w-full sm:w-auto sm:flex-1 items-center gap-2 sm:justify-end">
                        <input
                          type="text"
                          placeholder="Search students..."
                          value={studentSearchTerm}
                          onChange={(e) => setStudentSearchTerm(e.target.value)}
                          className="flex-1 min-w-[160px] max-w-[220px] md:max-w-[280px] px-3 py-2 border border-pink-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-500 focus:border-transparent"
                        />
                        <button 
                          onClick={() => {
                            setNewFirstName('')
                            setNewMiddleName('')
                            setNewLastName('')
                            setNewId('')
                            setNewEmail('')
                            setEditingId(null)
                            setShowAddStudent(true)
                          }}
                          className="h-10 px-3 inline-flex items-center bg-gradient-to-r from-pink-600 to-pink-700 text-white font-bold rounded md:rounded-md hover:from-pink-700 hover:to-pink-800 text-xs shrink-0"
                          style={{ textShadow: '0 1px 3px rgba(0,0,0,0.3)' }}
                        >
                          + Add Student
                        </button>
                      </div>
                   </div>
                    {/* Controls on small screens: below title, search + add side by side */}
                    <div className="sm:hidden mb-3">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Search students..."
                          value={studentSearchTerm}
                          onChange={(e) => setStudentSearchTerm(e.target.value)}
                          className="flex-1 px-3 py-2 border border-pink-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-500 focus:border-transparent"
                        />
                        <button 
                          onClick={() => {
                            setNewFirstName('')
                            setNewMiddleName('')
                            setNewLastName('')
                            setNewId('')
                            setNewEmail('')
                            setEditingId(null)
                            setShowAddStudent(true)
                          }}
                          className="h-10 px-3 inline-flex items-center bg-gradient-to-r from-pink-600 to-pink-700 text-white font-bold rounded hover:from-pink-700 hover:to-pink-800 text-xs shrink-0"
                          style={{ textShadow: '0 1px 3px rgba(0,0,0,0.3)' }}
                        >
                          + Add
                        </button>
                      </div>
                    </div>

                    <div className="space-y-3 max-h-80 md:max-h-96 overflow-y-auto pr-1 overflow-x-hidden">
                      {(() => {
                        const filteredStudents = [...students]
                          .filter(s => {
                            if (!studentSearchTerm.trim()) return true
                            const searchTerm = studentSearchTerm.toLowerCase()
                            const name = (s.name || '').toLowerCase()
                            const id = (s.id || '').toLowerCase()
                            const email = (s.email || '').toLowerCase()
                            return name.includes(searchTerm) || id.includes(searchTerm) || email.includes(searchTerm)
                          })
                          .sort((a,b) => {
                            const la = (a.name || '').trim().split(/\s+/).pop()?.toLowerCase() || ''
                            const lb = (b.name || '').trim().split(/\s+/).pop()?.toLowerCase() || ''
                            if (la < lb) return -1
                            if (la > lb) return 1
                            return 0
                          })

                        if (filteredStudents.length === 0 && studentSearchTerm.trim()) {
                          return (
                            <div className="text-center py-8 text-gray-500">
                              <p>No students found matching "{studentSearchTerm}"</p>
                            </div>
                          )
                        }

                        return filteredStudents.map(s => (
                        <div key={s.id} className="flex items-center justify-between gap-2 p-3 bg-white rounded-lg border border-pink-100 shadow-sm">
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-gray-900 truncate" title={formatTitleCase(s.name)}>{formatTitleCase(s.name)}</div>
                            <div className="mt-0.5 text-xs text-gray-500">ID: {s.id}</div>
                            <div className="text-xs text-gray-500 truncate" title={s.email}>Email: {s.email}</div>
                            </div>
                          <div className="flex gap-2 flex-shrink-0">
                            <button 
                              onClick={() => { 
                                // Use the separate name fields if they exist, otherwise fall back to parsing the name
                                const first = s.first_name || ''
                                const middle = s.middle_name || ''
                                const last = s.last_name || ''
                                
                                setNewFirstName(first)
                                setNewMiddleName(middle)
                                setNewLastName(last)
                                setNewId(String(s.id))
                                setNewEmail(s.email || '')
                                setEditingId(s.id)
                                setShowAddStudent(true)
                              }} 
                              className="px-3 py-1.5 bg-gradient-to-r from-pink-600 to-pink-700 text-white font-bold rounded-md hover:from-pink-700 hover:to-pink-800 text-sm"
                              style={{ textShadow: '0 1px 3px rgba(0,0,0,0.3)' }}
                            >
                              Edit
                            </button>
                            <button type="button"
                              onClick={() => removeStudent(s.id)} 
                              className="px-3 py-1.5 bg-red-500 text-white rounded-md hover:bg-red-600 text-sm"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                        ))
                        })()
                      }
                      {students.length === 0 && (
                        <div className="text-center py-8 text-gray-500">
                          No students added yet. Add your first student above.
                        </div>
                      )}
                    </div>

                    {/* Import removed here; moved into Add Student modal */}
                  </div>
          </div>

                {/* Add Student Card (modal) */}
                {showAddStudent && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4" onClick={() => {
                    setShowAddStudent(false)
                    setEditingId(null)
                    setNewFirstName('')
                    setNewMiddleName('')
                    setNewLastName('')
                    setNewId('')
                    setNewEmail('')
                  }}>
                    <div className="relative z-10 w-full max-w-md bg-white rounded-2xl shadow-xl border border-pink-100" onClick={(e) => e.stopPropagation()}>
                      <div className="p-5">
                        <h4 className="text-lg font-semibold text-pink-700 mb-3">{editingId ? 'Edit Student' : 'Add New Student'}</h4>
                        
                        <div className="mb-3">
                          <label className="block text-sm font-semibold text-pink-700 mb-2">First Name</label>
                          <input value={newFirstName} onChange={e => setNewFirstName(e.target.value)} className="w-full px-3 py-2 border border-pink-200 rounded-md bg-white mb-2" placeholder="First" />
                          
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            <input value={newMiddleName} onChange={e => setNewMiddleName(e.target.value)} className="w-full px-3 py-2 border border-pink-200 rounded-md bg-white" placeholder="Middle" />
                            <input value={newLastName} onChange={e => setNewLastName(e.target.value)} className="w-full px-3 py-2 border border-pink-200 rounded-md bg-white" placeholder="Last" />
                          </div>
                        </div>
                        
                        <div className="mb-3">
                          <label className="block text-sm font-semibold text-pink-700 mb-2">Student ID and Email</label>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            <input value={newId} onChange={e => setNewId(e.target.value)} className="w-full px-3 py-2 border border-pink-200 rounded-md bg-white" placeholder="Student ID" />
                            <input value={newEmail} onChange={e => setNewEmail(e.target.value)} className="w-full px-3 py-2 border border-pink-200 rounded-md bg-white" placeholder="Student Email" />
                          </div>
                        </div>
                        <div className="mt-4 pt-4 border-t border-gray-200">
                          <h5 className="text-sm font-semibold text-pink-700 mb-2">Import Students (.csv)</h5>
                          <div className="space-y-2">
                            <label className="block w-full px-4 py-2 bg-white border border-pink-200 rounded-lg cursor-pointer hover:bg-pink-50 text-sm text-center">
                              <input type="file" accept=".csv,text/csv" onChange={async e => { const f = e.target.files && e.target.files[0]; if (f) { await handleImportCsv(f) }; e.target.value=''; }} className="hidden" />
                              Choose CSV
                            </label>
                            <div className="text-xs text-gray-500 text-center">Headers: "First," "Last," "Student ID," "Student Mail"</div>
                          </div>
                          {importMessage && <div className="mt-2 text-sm text-green-600">{importMessage}</div>}
                        </div>
                        <div className="mt-4 flex gap-2">
                          <button onClick={() => {
                            setShowAddStudent(false)
                            setEditingId(null)
                            setNewFirstName('')
                            setNewMiddleName('')
                            setNewLastName('')
                            setNewId('')
                            setNewEmail('')
                          }} className="px-5 py-2 rounded-lg bg-gray-100 text-gray-700 font-semibold">Cancel</button>
                          <button onClick={() => { addStudentManual(); setShowAddStudent(false); }} className="flex-1 px-5 py-2 rounded-lg bg-pink-600 text-white font-semibold hover:bg-pink-700">{editingId ? 'Save Changes' : 'Add Student'}</button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Session Files Tab */}
          {activeTab === 'files' && (
            <div className="bg-white rounded-lg shadow-lg mt-2 md:mt-3 lg:mt-0">
              <div className="p-6 border-b border-gray-200">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="text-xl font-semibold text-pink-700">📁 Session Files</h3>
                    <p className="text-gray-600 mt-1">Download and manage attendance reports from previous sessions</p>
                  </div>
                  {sessionReports.length > 0 && (
                    <button
                      onClick={deleteAllReports}
                      className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 text-sm font-medium transition-colors"
                      title="Delete all session reports"
                    >
                      Delete All
                    </button>
                  )}
                </div>
            </div>

              {/* End Session control moved to burger menu for mobile */}

              <div className="p-6">
                {sessionReports.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    <div className="text-lg mb-2">📁 No session files yet</div>
                    <p>Session reports will appear here after you end attendance sessions.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {[...sessionReports]
                      .sort((a,b) => {
                        const aEnd = a?.endedAt || a?.endTime || a?.startedAt || 0
                        const bEnd = b?.endedAt || b?.endTime || b?.startedAt || 0
                        return new Date(bEnd) - new Date(aEnd)
                      })
                      .map(rep => (
                      <div key={rep.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
            <div>
                          <div className="font-medium text-gray-900">{rep.fileName}</div>
                          <div className="text-sm text-gray-500 mt-1">
                            {rep.startedAt && rep.endedAt && (
                              <>
                                Session: {new Date(rep.startedAt).toLocaleString(undefined, { hour12: true })} → {new Date(rep.endedAt).toLocaleString(undefined, { hour12: true })}
                              </>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-2">
                          <button 
                            onClick={() => downloadReport(rep)} 
                            className="px-3 py-1 bg-pink-600 text-white rounded-md hover:bg-pink-700 text-sm w-32"
                          >
                            Download
                          </button>
                          <button type="button"
                            onClick={() => deleteReport(rep.id)} 
                            className="px-3 py-1 bg-red-600 text-white rounded-md hover:bg-red-700 text-sm w-32"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          
          </div>
      </div>

      {/* Student Quiz Modal */}
      {showStudentQuizModal && selectedStudentEmail && (() => {
        let all = classQuizData
        // Deployed quizzes should always show regardless of activation status
        // Apply search
        if (quizSearch.trim()) {
          const term = quizSearch.trim().toLowerCase()
          all = all.filter(q => (q.name||'').toLowerCase().includes(term))
        }
        const selected = all.find(q => q.id === selectedQuizId) || all[0]
        return selected
      })() && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black bg-opacity-50">
          <div className="bg-white rounded-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
            {(() => {
              let all = classQuizData
              // Deployed quizzes should always show regardless of activation status
              // Apply search
              if (quizSearch.trim()) {
                const term = quizSearch.trim().toLowerCase()
                all = all.filter(q => (q.name||'').toLowerCase().includes(term))
              }
              const selected = all.find(q => q.id === selectedQuizId) || all[0]
              
              if (!selected) return <div className="text-center py-8 text-gray-500">No quiz selected.</div>;
              
              // Calculate currentAttempt at the top level
              const attempts = getStudentAttempts(selectedStudentEmail, selected.id).sort((a,b) => new Date(b.timestamp) - new Date(a.timestamp));
              const topAttempt = attempts.length > 0 ? attempts.slice().sort((a,b) => b.score - a.score)[0] : null;
              const currentAttempt = selectedAttemptId ? attempts.find(a => a.id === selectedAttemptId) : topAttempt;
              
              return (
                <>
                  <div className="p-6 border-b border-gray-200">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-xl font-bold text-pink-700">{formatLeaderboardName(students.find(s => s.email === selectedStudentEmail)) || selectedStudentEmail}</h3>
                        <p className="text-gray-600">Student ID: {students.find(s => s.email === selectedStudentEmail)?.id || selectedStudentEmail}</p>
                      </div>
                      <div className="text-right mr-16">
                        {(() => {
                          // Calculate total possible points and earned points
                          const totalPossiblePoints = (selected?.questions || []).reduce((sum, q) => sum + (q.points || 1), 0);
                          const earnedPoints = currentAttempt?.detail?.earnedPoints || 0;
                          const score = currentAttempt?.score || 0;
                          return (
                            <div className={`text-lg font-semibold ${currentAttempt?.passed ? 'text-green-600' : 'text-red-600'}`}>
                              Score: {earnedPoints}/{totalPossiblePoints} ({score}%)
                            </div>
                          );
                        })()}
                      </div>
                      <button
                        onClick={() => {
                          setShowStudentQuizModal(false);
                          setSelectedStudentEmail(null);
                          setSelectedAttemptId(null);
                          setEssayEditDraft(null);
                        }}
                        className="text-gray-500 hover:text-gray-700 text-2xl"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                  
                  <div className="p-6">
                    {(() => {
                      if (!attempts.length) {
                        return <div className="text-center py-8 text-gray-500">No attempts found.</div>;
                      }

                return (
                  <div className="space-y-6">
                    {/* Attempt Selection */}
                    {attempts.length > 0 && (
                      <div className="bg-gray-50 p-4 rounded-lg">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                          <label className="font-semibold text-gray-700 whitespace-nowrap">Select Attempt:</label>
                          <select
                            value={currentAttempt?.id || ''}
                            onChange={(e) => setSelectedAttemptId(e.target.value)}
                            className="w-full sm:w-80 px-3 py-2 border border-gray-300 rounded bg-white focus:outline-none focus:ring-2 focus:ring-pink-500"
                          >
                            {attempts.map(attempt => (
                              <option key={attempt.id} value={attempt.id}>
                              {attempt.score}% - {new Date(attempt.timestamp).toLocaleDateString()}
                              </option>
                          ))}
                          </select>
                        </div>
                      </div>
                    )}

                    {/* Quiz Questions and Student Answers */}
                    <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
                      <h4 className="font-semibold text-gray-700">Quiz Questions and Student Answers:</h4>
                      {(selected.questions || []).map((q, idx) => {
                        const isMc = q.type === 'mc';
                        const studentAnswer = currentAttempt?.detail?.questionAnswers?.find(qa => qa.questionId === q.id);
                        const correctIdx = isMc ? (q.correctIndex ?? 0) : null;
                        const correctIndexes = isMc ? (q.correctIndexes || [correctIdx]) : [];
                        const hasMultipleCorrect = correctIndexes.length > 1;
                        
                        // Calculate student points for this question
                        let studentPoints = 0;
                        const totalPoints = q.points || 1;
                        
                        if (isMc) {
                          // For multiple choice, check if student got it correct
                          const isCorrect = studentAnswer?.isCorrect || false;
                          studentPoints = isCorrect ? totalPoints : 0;
                        } else {
                          // For essay questions, use the actual awarded points from AI scoring
                          const essayResult = currentAttempt?.detail?.essayResults?.find(er => er.questionId === q.id);
                          studentPoints = essayResult?.awardedPoints || 0;
                        }

                        return (
                          <div key={q.id} className="bg-pink-50 rounded-lg p-4 border border-pink-200">
                            <div className="flex justify-between items-center mb-3">
                              <div className="text-base font-semibold text-pink-700">Q{idx+1}. {q.question || q.text || ''}</div>
                              <div className="text-sm text-gray-600">
                                Points: {studentPoints}/{totalPoints}
                              </div>
                            </div>
                            <div className="space-y-2">
                              {isMc ? (
                                (q.options || []).map((opt, i) => {
                                  const isCorrect = correctIndexes.includes(i);
                                  const isStudentAnswer = studentAnswer?.userAnswerIndex === i;
                                  return (
                                    <div key={i} className={`flex items-center gap-2 ${
                                      isCorrect ? 'text-green-700 font-semibold' : 
                                      isStudentAnswer ? 'text-red-700 font-semibold' : 'text-gray-700'
                                    }`}>
                                      <input 
                                        type={hasMultipleCorrect ? "checkbox" : "radio"}
                                        checked={isStudentAnswer}
                                        readOnly
                                        className="w-4 h-4"
                                      />
                                      <span className="font-medium">{String.fromCharCode(65+i)}.</span>
                                      <span>{opt}</span>
                                      {isCorrect && <span className="text-green-600 text-sm">(Correct)</span>}
                                      {isStudentAnswer && !isCorrect && <span className="text-red-600 text-sm">(Student's Answer)</span>}
                                    </div>
                                  );
                                })
                              ) : (
                                <div className="space-y-2">
                                  <div className="text-green-700 font-semibold bg-green-50 p-2 rounded border border-green-200">
                                    Correct Answer: {q.answerKey || ''}
                                  </div>
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="text-gray-700 bg-gray-50 p-2 rounded border border-gray-200 flex-1">
                                      Student Answer: {studentAnswer?.studentAnswer || 'No answer provided'}
                                    </div>
                                    <button
                                      onClick={() => {
                                        if (!currentAttempt) return;
                                        try {
                                          setSelectedAttemptId(currentAttempt.id);
                                          let existing = []
                                          if (currentAttempt.detail?.essayResults && Array.isArray(currentAttempt.detail.essayResults) && currentAttempt.detail.essayResults.length) {
                                            existing = currentAttempt.detail.essayResults
                                          } else if (currentAttempt.detail?.questionAnswers && Array.isArray(currentAttempt.detail.questionAnswers)) {
                                            existing = (currentAttempt.detail.questionAnswers || []).filter(qa => qa.type !== 'mc').map(qa => ({
                                              questionId: qa.questionId,
                                              score: 0,
                                              passed: false,
                                              similarity: 0,
                                              feedback: 'No AI analysis available'
                                            }))
                                          }
                                          setEssayEditDraft(Array.isArray(existing) ? JSON.parse(JSON.stringify(existing)) : [])
                                        } catch (e) {
                                          console.error('Edit essay init error', e)
                                          setEssayEditDraft([])
                                        }
                                      }} 
                                      className="text-xs px-3 py-1 rounded bg-pink-600 text-white hover:bg-pink-700 whitespace-nowrap"
                                    >
                                      Edit Essay Score
                                    </button>
                                  </div>
                                  
                                  {/* AI Feedback Display */}
                                  {(() => {
                                    const essayResult = currentAttempt?.detail?.essayResults?.find(er => er.questionId === q.id);
                                    if (essayResult && essayResult.feedback) {
                                      if (essayResult.needsManualEvaluation) {
                                        return (
                                          <div className="mt-3 p-3 bg-orange-50 rounded-lg border border-orange-200">
                                            <div className="text-sm font-semibold text-orange-800 mb-2">⏳ Manual Evaluation Required:</div>
                                            <div className="space-y-2">
                                              <div className="text-sm text-orange-700">
                                                <strong>Status:</strong> {essayResult.feedback}
                                              </div>
                                              <div className="text-xs text-orange-600">
                                                <strong>Note:</strong> No reference answer was provided. Please evaluate this answer manually and update the score.
                                              </div>
                                            </div>
                                          </div>
                                        );
                                      } else {
                                        return (
                                          <div className="mt-3 p-3 bg-blue-50 rounded-lg border border-blue-200">
                                            <div className="text-sm font-semibold text-blue-800 mb-2">🤖 AI Feedback:</div>
                                            <div className="space-y-2">
                                              <div className="text-sm text-blue-700">
                                                <strong>Feedback:</strong> {essayResult.feedback}
                                              </div>
                                              {essayResult.strengths && (
                                                <div className="text-sm text-blue-700">
                                                  <strong>Strengths:</strong> {essayResult.strengths}
                                                </div>
                                              )}
                                              {essayResult.improvements && (
                                                <div className="text-sm text-blue-700">
                                                  <strong>Improvements:</strong> {essayResult.improvements}
                                                </div>
                                              )}
                                              <div className="text-xs text-blue-600">
                                                <strong>AI Score:</strong> {essayResult.aiScore || `${essayResult.similarity}%`}
                                              </div>
                                            </div>
                                          </div>
                                        );
                                      }
                                    }
                                    return null;
                                  })()}
                                  
                                  {/* Essay Editing Interface for this specific question */}
                                  {selectedAttemptId === currentAttempt?.id && essayEditDraft && essayEditDraft.some(er => er.questionId === q.id) && (
                                    <div className="mt-3 p-3 rounded-lg border border-pink-200 bg-white">
                                      <div className="text-sm text-gray-600 mb-3">Edit score for this question:</div>
                                      {essayEditDraft.filter(er => er.questionId === q.id).map(er => (
                                        <div key={er.questionId} className="space-y-3">
                                          <div className="flex items-center justify-between gap-3">
                                            <div className="flex-1">
                                              <div className="text-sm font-medium text-gray-700">Question Score</div>
                                              <div className="text-xs text-gray-500">Enter score out of {q.points || 1} points</div>
                                            </div>
                                            <div className="flex items-center gap-2">
                                              <input
                                                type="number"
                                                min="0"
                                                max={q.points || 1}
                                                step="0.1"
                                                value={er.score || 0}
                                                onChange={(e) => {
                                                  const score = parseFloat(e.target.value) || 0
                                                  const passed = score >= ((q.points || 1) * 0.6) // 60% threshold
                                                  const newDraft = essayEditDraft.map(d => 
                                                    d.questionId === er.questionId ? { ...d, score, passed } : d
                                                  )
                                                  setEssayEditDraft(newDraft)
                                                }}
                                                className="w-20 px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-pink-300"
                                              />
                                              <span className="text-sm text-gray-500">/ {q.points || 1}</span>
                                            </div>
                                          </div>
                                          
                                          {/* Save/Cancel buttons */}
                                          <div className="flex gap-2 pt-2 border-t border-gray-200">
                                            <button
                                              onClick={() => {
                                                // Save the changes
                                                if (!currentAttempt) return;
                                                try {
                                                  // Update the attempt with new essay results
                                                  const updatedAttempt = {
                                                    ...currentAttempt,
                                                    detail: {
                                                      ...currentAttempt.detail,
                                                      essayResults: essayEditDraft
                                                    }
                                                  };
                                                  
                                                  // Recalculate total score
                                                  const totalPoints = (selected?.questions || []).reduce((sum, question) => sum + (question.points || 1), 0);
                                                  const earnedPoints = (selected?.questions || []).reduce((sum, question) => {
                                                    if (question.type === 'mc') {
                                                      // For MC questions, use existing logic
                                                      const studentAnswer = currentAttempt.detail?.questionAnswers?.find(qa => qa.questionId === question.id);
                                                      const isCorrect = studentAnswer?.userAnswerIndex === (question.correctIndex ?? 0);
                                                      return sum + (isCorrect ? (question.points || 1) : 0);
                                                    } else {
                                                      // For essay questions, use the edited score
                                                      const essayResult = essayEditDraft.find(er => er.questionId === question.id);
                                                      return sum + (essayResult?.score || 0);
                                                    }
                                                  }, 0);
                                                  
                                                  const newScore = Math.round((earnedPoints / totalPoints) * 100);
                                                  const newPassed = newScore >= (selected.passPercentage || 70);
                                                  
                                                  updatedAttempt.score = newScore;
                                                  updatedAttempt.passed = newPassed;
                                                  
                                                  // Update the attempt in the database
                                                  updateAttempt(selected.id, currentAttempt.id, updatedAttempt);
                                                  
                                                  // Close editing mode
                                                  setSelectedAttemptId(null);
                                                  setEssayEditDraft(null);
                                                } catch (e) {
                                                  console.error('Error saving essay scores:', e);
                                                  alert('Failed to save changes. Please try again.');
                                                }
                                              }}
                                              className="px-3 py-1 text-xs bg-green-600 text-white rounded hover:bg-green-700 transition-colors"
                                            >
                                              Save Changes
                                            </button>
                                            <button
                                              onClick={() => {
                                                // Cancel editing - reset to original state
                                                setSelectedAttemptId(null);
                                                setEssayEditDraft(null);
                                              }}
                                              className="px-3 py-1 text-xs bg-gray-500 text-white rounded hover:bg-gray-600 transition-colors"
                                            >
                                              Cancel
                                            </button>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Essay Score Editing */}

                    </div>
                  );
                })()}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
      
      {/* Toast Notification */}
      {showToast && (
        <div className="fixed bottom-6 right-6 z-50 animate-slide-up">
          <div className="bg-green-600 text-white px-6 py-3 rounded-lg shadow-lg flex items-center space-x-2">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
            <span className="font-medium">{toastMessage}</span>
          </div>
        </div>
      )}
    </div>
  )
}


