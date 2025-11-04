import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { useClassData } from '../contexts/ClassDataContext'
import { useQuiz } from '../contexts/QuizContext'

// Simple logger helper
const logAction = (msg, data) => {
  try {
    console.log('[QuizChecker]', msg, data || '')
  } catch {}
}

export default function QuizChecker() {
  const { classes } = useClassData()
  const { getAllDeployedQuizzesForClass, getArchivedQuizzesForClass, getQuizAttempts, updateAttempt } = useQuiz()

  const strands = Object.keys(classes)
  const [strand, setStrand] = useState('')
  const [selectedClassId, setSelectedClassId] = useState(null)
  const [quizId, setQuizId] = useState(null)
  const [studentEmail, setStudentEmail] = useState(null)
  const [attemptId, setAttemptId] = useState(null)
  const [attemptsCache, setAttemptsCache] = useState([])
  const [searchQuiz, setSearchQuiz] = useState('')
  const [searchStudent, setSearchStudent] = useState('')
  const [tab, setTab] = useState('summary') // summary | answers | edit
  const [draft, setDraft] = useState(null) // draft editing object
  const [saving, setSaving] = useState(false)
  const [logs, setLogs] = useState([])
  const [dirty, setDirty] = useState(false)

  const pushLog = useCallback((action, data) => {
    const entry = { ts: new Date().toISOString(), action, data }
    setLogs(l => [...l.slice(-199), entry])
    logAction(action, data)
  }, [])

  // Reset all selections to defaults when QuizChecker opens
  useEffect(() => {
    setStrand(strands[0] || '')
    setSelectedClassId(null)
    setQuizId(null)
    setStudentEmail(null)
    setAttemptId(null)
    setSearchQuiz('')
    setSearchStudent('')
    setTab('summary')
    setDraft(null)
    setDirty(false)
    setAttemptsCache([])
    setLogs([])
    pushLog('quiz_checker_opened', { reset: true })
  }, []) // Only run on mount

  // Guard unsaved edits on unload
  useEffect(() => {
    const handler = (e) => {
      if (dirty) {
        e.preventDefault(); e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty])

  const strandClasses = classes[strand] || []
  const quizzes = useMemo(() => {
    const list = []
    
    // Enhanced debugging with localStorage inspection
    console.group(`[QuizChecker] Data Debugging - Strand: ${strand}`);
    console.log('📍 Selected Class ID:', selectedClassId);
    console.log('🏫 Strand Classes:', strandClasses);
    
    // Quiz data is now managed by Firebase - no localStorage inspection needed
    
    if (selectedClassId) {
      // Show quizzes only from selected class
      const cls = strandClasses.find(c => c.id === selectedClassId)
      if (cls) {
        const act = getAllDeployedQuizzesForClass(cls.id)
        const ended = getArchivedQuizzesForClass(cls.id)
        console.log(`📋 Selected Class "${cls.name}" (${cls.id}):`, { 
          activeQuizzes: act.map(q => ({ name: q.name, activated: q.activated, id: q.id })),
          endedQuizzes: ended.map(q => ({ name: q.name, archivedAt: q.archivedAt, id: q.id })),
          activeCount: act.length,
          endedCount: ended.length 
        })
        act.forEach(q => list.push({ ...q, className: cls.name, source: 'active' }))
        ended.forEach(q => list.push({ ...q, className: cls.name, source: 'ended' }))
      } else {
        console.warn('⚠️ Selected class not found in strand classes');
      }
    } else if (strand && strandClasses.length > 0) {
      // Show quizzes from all classes in the strand
      console.log(`📚 Processing ALL classes in ${strand} strand:`);
      strandClasses.forEach(cls => {
        const act = getAllDeployedQuizzesForClass(cls.id)
        const ended = getArchivedQuizzesForClass(cls.id)
        console.log(`  📝 Class "${cls.name}" (${cls.id}):`, { 
          activeCount: act.length,
          endedCount: ended.length,
          activeQuizzes: act.map(q => q.name),
          endedQuizzes: ended.map(q => q.name)
        })
        act.forEach(q => list.push({ ...q, className: cls.name, source: 'active' }))
        ended.forEach(q => list.push({ ...q, className: cls.name, source: 'ended' }))
      })
    } else {
      console.log('🔍 No strand selected or no classes in strand');
    }
    
    const filtered = list
      .filter(q => !searchQuiz.trim() || q.name.toLowerCase().includes(searchQuiz.toLowerCase()))
      .sort((a,b)=> new Date(b.deployedAt || b.archivedAt || 0) - new Date(a.deployedAt || a.archivedAt || 0))
    
    console.log(`✅ FINAL RESULT: ${filtered.length} quizzes found`);
    filtered.forEach(q => {
      console.log(`  🎯 "${q.name}" from ${q.className} (${q.source}, ${q.activated ? 'active' : 'inactive'})`);
    });
    console.groupEnd();
    
    return filtered
  }, [strandClasses, selectedClassId, strand, searchQuiz, getAllDeployedQuizzesForClass, getArchivedQuizzesForClass])

  const selectedQuiz = quizzes.find(q => q.id === quizId)

  useEffect(() => {
    if (selectedQuiz) {
      const atts = getQuizAttempts(selectedQuiz.id)
      setAttemptsCache(atts)
      pushLog('load_attempts', { quizId: selectedQuiz.id, count: atts.length })
    } else {
      setAttemptsCache([])
      setStudentEmail(null)
      setAttemptId(null)
    }
    setTab('summary')
    setDraft(null)
    setDirty(false)
  }, [quizId, selectedQuiz, getQuizAttempts, pushLog])

  const quizClass = selectedQuiz ? strandClasses.find(c => c.id === selectedQuiz.deployedTo) : null
  const students = useMemo(() => {
    if (!quizClass) return []
    return (quizClass.students || [])
      .filter(s => !searchStudent.trim() || s.name.toLowerCase().includes(searchStudent.toLowerCase()) || s.id?.toString().includes(searchStudent))
      .sort((a,b)=> a.name.localeCompare(b.name))
  }, [quizClass, searchStudent])

  const attemptsForStudent = useMemo(() => {
    if (!studentEmail) return []
    return attemptsCache.filter(a => a.studentEmail === studentEmail).sort((a,b)=> new Date(b.timestamp) - new Date(a.timestamp))
  }, [attemptsCache, studentEmail])

  const selectedAttempt = attemptsForStudent.find(a => a.id === attemptId) || attemptsForStudent[0]

  useEffect(() => {
    if (!attemptId && attemptsForStudent.length) setAttemptId(attemptsForStudent[0].id)
  }, [attemptId, attemptsForStudent])

  // Draft creation for edit tab
  useEffect(() => {
    if (tab === 'edit' && selectedAttempt && !draft) {
      const passPct = selectedQuiz?.passPercentage || 70
      setDraft({
        score: selectedAttempt.score,
        passed: selectedAttempt.passed,
        comments: selectedAttempt.detail?.teacherComments || '',
        questionAnswers: selectedAttempt.detail?.questionAnswers ? JSON.parse(JSON.stringify(selectedAttempt.detail.questionAnswers)) : [],
        essayResults: selectedAttempt.detail?.essayResults ? JSON.parse(JSON.stringify(selectedAttempt.detail.essayResults)) : [],
        passPct,
        original: { score: selectedAttempt.score, passed: selectedAttempt.passed }
      })
    }
    if (tab !== 'edit') {
      setDraft(null); setDirty(false)
    }
  }, [tab, selectedAttempt, draft, selectedQuiz])

  const recalcDraft = useCallback((nextDraft) => {
    if (!selectedQuiz) return nextDraft
    const totalQuestions = selectedQuiz.questions?.length || 0
    let mcCorrect = 0
    nextDraft.questionAnswers.forEach(q => { if (q.type === 'mc' && q.isCorrect) mcCorrect++ })
    // Essay: treat passed essay results as correct
    let essayPassed = 0
    nextDraft.essayResults.forEach(r => { if (r.passed) essayPassed++ })
    const correct = mcCorrect + essayPassed
    const percentage = totalQuestions ? Math.round((correct / totalQuestions) * 100) : 0
    nextDraft.score = percentage
    nextDraft.passed = percentage >= (nextDraft.passPct || 70)
    return { ...nextDraft }
  }, [selectedQuiz])

  const toggleMCAnswer = (qid) => {
    setDraft(d => {
      if (!d) return d
      const next = { ...d, questionAnswers: d.questionAnswers.map(q => q.questionId === qid ? { ...q, isCorrect: !q.isCorrect } : q) }
      setDirty(true)
      return recalcDraft(next)
    })
  }

  const toggleEssayPassed = (qid) => {
    setDraft(d => {
      if (!d) return d
      const next = { ...d, essayResults: d.essayResults.map(r => r.questionId === qid ? { ...r, passed: !r.passed } : r) }
      setDirty(true)
      return recalcDraft(next)
    })
  }

  const updateComments = (v) => { setDraft(d => { if(!d) return d; setDirty(true); return { ...d, comments: v } }) }

  const saveDraft = () => {
    if (!selectedAttempt || !selectedQuiz || !draft) return
    setSaving(true)
    const updates = {
      score: draft.score,
      passed: draft.passed,
      detail: {
        ...(selectedAttempt.detail || {}),
        questionAnswers: draft.questionAnswers,
        essayResults: draft.essayResults,
        teacherComments: draft.comments,
        manualAdjust: {
          previousScore: selectedAttempt.score,
            previousPassed: selectedAttempt.passed,
            adjustedAt: new Date().toISOString()
        }
      }
    }
    const ok = updateAttempt(selectedQuiz.id, selectedAttempt.id, updates)
    pushLog('save_attempt', { ok, attemptId: selectedAttempt.id, updates })
    const refreshed = getQuizAttempts(selectedQuiz.id)
    setAttemptsCache(refreshed)
    setSaving(false)
    setDirty(false)
  }

  const safeChange = (fn) => {
    if (dirty) {
      const ok = window.confirm('You have unsaved changes. Continue and discard them?')
      if (!ok) return
    }
    fn()
  }

  const actionPanel = selectedQuiz && studentEmail && selectedAttempt

  return (
    <div className="flex flex-col xl:flex-row gap-6 min-h-[600px]">
      {/* Left Panel: Strand → Class → Quiz */}
      <div className="w-full xl:w-50 flex flex-col gap-6">
        
        {/* Select a Strand */}
        <div className="p-5 rounded-xl bg-white shadow-md border border-pink-100">
          <h2 className="text-lg font-bold text-pink-800 mb-4">Select a Strand</h2>
          <div className="grid grid-cols-2 gap-3">
            {strands.map(s => (
              <button 
                key={s} 
                onClick={()=> safeChange(()=>{ setStrand(s); setSelectedClassId(null); setQuizId(null); setStudentEmail(null); })} 
                className={`px-4 py-3 rounded-lg text-sm font-semibold border-2 transition-all ${
                  strand===s 
                    ? 'bg-pink-700 text-white border-pink-800 shadow-lg ring-2 ring-pink-300 ring-opacity-50 transform scale-105'
                    : 'bg-pink-50 text-pink-700 border-pink-200 hover:bg-pink-100 hover:border-pink-400'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* Select a Class */}
        <div className="p-5 rounded-xl bg-white shadow-md border border-pink-100">
          <h2 className="text-lg font-bold text-pink-800 mb-4">Select a Class</h2>
          {!strand ? (
            <div className="text-sm text-gray-400 italic py-4">Please select a strand first</div>
          ) : strandClasses.length === 0 ? (
            <div className="text-sm text-gray-400 italic py-4">No classes in {strand} strand</div>
          ) : (
            <div className="space-y-2">
              {strandClasses.map(cls => (
                <button 
                  key={cls.id} 
                  onClick={()=> safeChange(()=>{ setSelectedClassId(cls.id); setQuizId(null); setStudentEmail(null); })}
                  className={`w-full text-left p-3 rounded-lg border-2 transition-all ${
                    selectedClassId===cls.id 
                      ? 'bg-pink-700 text-white border-pink-800 shadow-lg ring-2 ring-pink-300 ring-opacity-50 transform scale-[1.02]'
                      : 'border-pink-200 bg-pink-50 text-pink-700 hover:bg-pink-100 hover:border-pink-400'
                  }`}
                >
                  <div className="font-semibold">{cls.name}</div>
                  <div className={`text-xs mt-1 ${
                    selectedClassId===cls.id ? 'text-pink-100' : 'text-gray-500'
                  }`}>{(cls.students || []).length} students</div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Select a Quiz */}
        <div className="p-5 rounded-xl bg-white shadow-md border border-pink-100 flex flex-col min-h-[280px]">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-lg font-bold text-pink-800">Select a Quiz</h2>
            <input 
              value={searchQuiz} 
              onChange={e=> setSearchQuiz(e.target.value)} 
              placeholder="Search quizzes" 
              className="text-xs px-3 py-2 border border-pink-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-300 bg-pink-50" 
            />
          </div>
          {strand && (
            <div className="text-xs text-gray-500 mb-3">
              {selectedClassId 
                ? `Showing quizzes from selected class only`
                : `Showing all quizzes from ${strand} strand${strandClasses.length > 1 ? ` (${strandClasses.length} classes)` : ''}`
              }
            </div>
          )}
          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {!strand ? (
              <div className="text-sm text-gray-400 italic py-4">Please select a strand first</div>
            ) : quizzes.length === 0 ? (
              <div className="text-sm text-gray-400 italic py-4">
                {selectedClassId ? 'No quizzes found in selected class' : 'No quizzes found in this strand'}
              </div>
            ) : (
              quizzes.map(q => (
                <div 
                  key={q.id} 
                  onClick={()=> safeChange(()=>{ setQuizId(q.id); setStudentEmail(null); setAttemptId(null); })} 
                  className={`p-4 rounded-lg border-2 cursor-pointer transition-all text-sm ${
                    quizId===q.id 
                      ? 'border-pink-800 bg-pink-50 shadow-lg ring-2 ring-pink-300 ring-opacity-50 transform scale-[1.02]'
                      : 'border-pink-100 bg-white hover:bg-pink-50 hover:border-pink-400'
                  }`}
                > 
                  <div className="flex justify-between items-center mb-2">
                    <span className="font-semibold text-pink-800 truncate" title={q.name}>{q.name}</span>
                    <span className={`text-[10px] px-2 py-1 rounded-full font-semibold ${q.archivedAt ? 'bg-red-100 text-red-600':'bg-green-100 text-green-600'}`}>
                      {q.archivedAt ? 'Ended':'Active'}
                    </span>
                  </div>
                  <div className="text-[11px] text-gray-500 flex justify-between">
                    <span>{q.className}</span>
                    <span>{(() => {
                      try {
                        const dateField = q.deployedAt || q.archivedAt
                        if (!dateField) return ''
                        const date = dateField.toDate ? dateField.toDate() : new Date(dateField)
                        return date.toLocaleDateString()
                      } catch (e) {
                        return 'Invalid Date'
                      }
                    })()}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Right Panel: Student Selection + Main Content */}
      <div className="flex-1 flex flex-col gap-6">
        
        {/* Select a Student - Thin Dropdown */}
        <div className="p-4 rounded-xl bg-white shadow-md border border-pink-100">
          <h2 className="text-lg font-bold text-pink-800 mb-3">Select a Student</h2>
          <div className="flex gap-3 items-center">
            <select 
              value={studentEmail || ''} 
              onChange={(e) => safeChange(() => { setStudentEmail(e.target.value || null); setAttemptId(null); })} 
              disabled={!selectedQuiz}
              className="flex-1 px-4 py-3 rounded-lg border border-pink-200 focus:outline-none focus:ring-2 focus:ring-pink-300 bg-pink-50 text-pink-700 font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <option value="">-- Select a student --</option>
              {students.map(st => (
                <option key={st.email} value={st.email}>{st.name} (ID: {st.id})</option>
              ))}
            </select>
            <input 
              value={searchStudent} 
              onChange={e=> setSearchStudent(e.target.value)} 
              placeholder="Filter students" 
              className="w-80 text-xs px-3 py-3 border border-pink-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-300 bg-pink-50"
            />
          </div>
          
          {/* Attempts Selection */}
          {studentEmail && attemptsForStudent.length > 0 && (
            <div className="mt-4 pt-4 border-t border-pink-100">
              <div className="text-sm font-semibold text-pink-700 mb-2">Attempts ({attemptsForStudent.length})</div>
              <div className="flex gap-2 flex-wrap">
                {attemptsForStudent.map((a,i) => (
                  <button 
                    key={a.id} 
                    onClick={() => safeChange(() => setAttemptId(a.id))} 
                    className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-all ${
                      attemptId===a.id 
                        ? 'bg-pink-700 text-white border-pink-700 shadow-md'
                        : 'bg-pink-50 text-pink-700 border-pink-200 hover:bg-pink-100'
                    }`}
                  >
                    #{attemptsForStudent.length - i} • {a.score}%
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Main Content Area */}
        <div className="flex-1 rounded-xl bg-white shadow-md border border-pink-100 overflow-hidden flex flex-col">
          {!actionPanel ? (
            <div className="flex-1 p-12 text-center flex flex-col items-center justify-center bg-gradient-to-br from-pink-50 to-pink-100">
              <div className="text-6xl mb-6 opacity-50">📊</div>
              <div className="text-xl font-bold text-pink-800 mb-2">Ready to Review</div>
              <div className="text-pink-600 max-w-md">Select a strand, class, quiz, and student to begin reviewing quiz attempts and adjusting scores.</div>
            </div>
          ) : (
            <>
              {/* Content Tabs */}
              <div className="p-5 border-b border-pink-100 bg-gradient-to-r from-pink-50 to-pink-100">
                <div className="flex gap-3 mb-3">
                  {['summary','answers','edit'].map(t => (
                    <button 
                      key={t} 
                      onClick={() => { if(t==='edit' && !draft) setDraft(null); safeChange(() => setTab(t)) }} 
                      className={`px-5 py-2 rounded-lg text-sm font-semibold border transition-all ${
                        tab===t 
                          ? 'bg-pink-700 text-white border-pink-700 shadow-md transform scale-105'
                          : 'bg-white text-pink-700 border-pink-200 hover:bg-pink-50'
                      }`}
                    >
                      {t==='summary'?'Summary':t==='answers'?'View Answers':'Edit Score'}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 text-xs text-pink-600">
                  <span className="font-semibold">{selectedQuiz.name}</span>
                  <span>•</span>
                  <span>{attemptsForStudent.length} attempt(s)</span>
                  <span>•</span>
                  <span>{students.find(s => s.email === studentEmail)?.name}</span>
                </div>
              </div>

              {/* Scrollable Content */}
              <div className="flex-1 overflow-y-auto p-6">
                {/* Summary Tab */}
                {tab==='summary' && selectedAttempt && (
                  <div className="grid md:grid-cols-4 gap-4">
                    <div className="p-4 rounded-lg border border-pink-200 bg-pink-50">
                      <div className="text-[10px] font-semibold text-pink-600 uppercase mb-1">Score</div>
                      <div className="text-2xl font-bold text-pink-700">{selectedAttempt.score}%</div>
                    </div>
                    <div className="p-4 rounded-lg border border-pink-200 bg-pink-50">
                      <div className="text-[10px] font-semibold text-pink-600 uppercase mb-1">Status</div>
                      <div className={`text-lg font-bold ${selectedAttempt.passed ? 'text-green-600':'text-red-600'}`}>
                        {selectedAttempt.passed?'Passed':'Failed'}
                      </div>
                    </div>
                    <div className="p-4 rounded-lg border border-pink-200 bg-pink-50">
                      <div className="text-[10px] font-semibold text-pink-600 uppercase mb-1">Attempt #</div>
                      <div className="text-2xl font-bold text-pink-700">
                        {attemptsForStudent.findIndex(a=>a.id===selectedAttempt.id) >= 0 
                          ? attemptsForStudent.length - attemptsForStudent.findIndex(a=>a.id===selectedAttempt.id)
                          : '-'}
                      </div>
                    </div>
                    <div className="p-4 rounded-lg border border-pink-200 bg-pink-50">
                      <div className="text-[10px] font-semibold text-pink-600 uppercase mb-1">Last Updated</div>
                      <div className="text-xs font-medium text-pink-700">
                        {new Date(selectedAttempt.timestampEdited || selectedAttempt.timestamp).toLocaleString(undefined, { hour12: true })}
                      </div>
                    </div>
                  </div>
                )}

                {/* View Answers Tab */}
                {tab==='answers' && selectedAttempt && (
                  <div className="space-y-4 text-sm">
                    {(selectedAttempt.detail?.questionAnswers || []).map(q => (
                      <div key={q.questionId} className="p-4 rounded-lg border border-gray-200 bg-gray-50">
                        <div className="flex items-start justify-between gap-4">
                          <div className="font-semibold text-pink-700">{q.questionText}</div>
                          <div className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                            q.type==='mc' 
                              ? (q.isCorrect ? 'bg-green-100 text-green-600':'bg-red-100 text-red-600')
                              : 'bg-pink-100 text-pink-700'
                          }`}>
                            {q.type==='mc' ? (q.isCorrect?'Correct':'Incorrect') : 'Essay'}
                          </div>
                        </div>
                        {q.type==='mc' && (
                          <div className="mt-2 text-xs text-gray-600">
                            Chosen Index: {q.userAnswerIndex ?? '—'} • Correct Index: {q.correctIndex}
                          </div>
                        )}
                      </div>
                    ))}
                    {(selectedAttempt.detail?.essayResults || []).map(r => (
                      <div key={r.questionId} className="p-4 rounded-lg border border-pink-100 bg-white">
                        <div className="flex items-start justify-between gap-4">
                          <div className="font-semibold text-pink-700">{r.questionText}</div>
                          <div className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                            r.passed ? 'bg-green-100 text-green-600':'bg-red-100 text-red-600'
                          }`}>
                            {r.passed ? 'AI Passed':'Review'}
                          </div>
                        </div>
                        <div className="mt-2 grid md:grid-cols-2 gap-3 text-xs">
                          <div className="bg-gray-50 p-2 rounded border max-h-40 overflow-y-auto">
                            <div className="font-medium mb-1 text-gray-700">Student</div>
                            {r.studentAnswer || <em className="text-gray-400">(No answer)</em>}
                          </div>
                          <div className="bg-gray-50 p-2 rounded border max-h-40 overflow-y-auto">
                            <div className="font-medium mb-1 text-gray-700">Key</div>
                            {r.teacherAnswer || <em className="text-gray-400">(No key)</em>}
                          </div>
                        </div>
                        {r.feedback && <div className="mt-2 text-[11px] text-gray-600">Feedback: {r.feedback}</div>}
                      </div>
                    ))}
                  </div>
                )}

                {/* Edit Score Tab */}
                {tab==='edit' && draft && selectedAttempt && (
                  <div className="space-y-6">
                    <div className="grid md:grid-cols-4 gap-4">
                      <div className="p-4 rounded-lg border border-pink-300 bg-pink-50">
                        <div className="text-[10px] font-semibold text-pink-600 uppercase mb-1">Calculated Score</div>
                        <div className="text-2xl font-bold text-pink-700">{draft.score}%</div>
                      </div>
                      <div className="p-4 rounded-lg border border-pink-300 bg-pink-50">
                        <div className="text-[10px] font-semibold text-pink-600 uppercase mb-1">Pass Threshold</div>
                        <div className="text-2xl font-bold text-pink-700">{draft.passPct}%</div>
                      </div>
                      <div className="p-4 rounded-lg border border-pink-300 bg-pink-50">
                        <div className="text-[10px] font-semibold text-pink-600 uppercase mb-1">Status</div>
                        <div className={`text-lg font-bold ${draft.passed ? 'text-green-600' : 'text-red-600'}`}>
                          {draft.passed ? 'Will Pass':'Will Fail'}
                        </div>
                      </div>
                      <div className="p-4 rounded-lg border border-pink-300 bg-pink-50">
                        <div className="text-[10px] font-semibold text-pink-600 uppercase mb-1">Dirty</div>
                        <div className={`text-lg font-bold ${dirty ? 'text-pink-700':'text-gray-400'}`}>
                          {dirty ? 'Yes':'No'}
                        </div>
                      </div>
                    </div>
                    
                    <div>
                      <h4 className="text-sm font-semibold text-pink-700 mb-2">Multiple Choice Overrides</h4>
                      <div className="space-y-2">
                        {draft.questionAnswers.filter(q=>q.type==='mc').map(q => (
                          <div key={q.questionId} className="flex items-center gap-3 p-3 bg-gray-50 rounded border border-gray-200">
                            <div className="flex-1 text-xs text-gray-700">
                              <span className="font-medium text-pink-700">{q.questionText}</span><br/> 
                              Answer Index: {q.userAnswerIndex ?? '—'} • Correct: {q.correctIndex}
                            </div>
                            <button 
                              onClick={()=> toggleMCAnswer(q.questionId)} 
                              className={`px-3 py-1 rounded text-xs font-semibold border ${
                                q.isCorrect 
                                  ? 'bg-green-100 text-green-700 border-green-300'
                                  : 'bg-red-100 text-red-600 border-red-300'
                              }`}
                            >
                              {q.isCorrect ? 'Mark Incorrect':'Mark Correct'}
                            </button>
                          </div>
                        ))}
                        {!draft.questionAnswers.some(q=>q.type==='mc') && 
                          <div className="text-xs text-gray-500">No multiple choice answers stored.</div>
                        }
                      </div>
                    </div>
                    
                    <div>
                      <h4 className="text-sm font-semibold text-pink-700 mb-2">Essay Overrides</h4>
                      <div className="space-y-2">
                        {draft.essayResults.map(r => (
                          <div key={r.questionId} className="p-3 rounded border flex items-start gap-3 bg-white">
                            <div className="flex-1 text-xs">
                              <div className="font-medium text-pink-700 mb-1">{r.questionText}</div>
                              <div className="text-gray-600 mb-1 line-clamp-3">{r.studentAnswer?.slice(0,180) || '(No answer)'}</div>
                              <div className="text-[10px] text-gray-400">Similarity {r.similarity || 0}%</div>
                            </div>
                            <button 
                              onClick={()=> toggleEssayPassed(r.questionId)} 
                              className={`px-3 py-1 rounded text-xs font-semibold border self-center ${
                                r.passed 
                                  ? 'bg-green-100 text-green-700 border-green-300'
                                  : 'bg-red-100 text-red-600 border-red-300'
                              }`}
                            >
                              {r.passed ? 'Mark Fail':'Mark Pass'}
                            </button>
                          </div>
                        ))}
                        {!draft.essayResults.length && 
                          <div className="text-xs text-gray-500">No essay answers stored.</div>
                        }
                      </div>
                    </div>
                    
                    <div>
                      <h4 className="text-sm font-semibold text-pink-700 mb-2">Teacher Comments</h4>
                      <textarea 
                        value={draft.comments} 
                        onChange={e=> updateComments(e.target.value)} 
                        rows={4} 
                        className="w-full text-xs p-3 rounded border border-pink-300 focus:outline-none focus:ring-2 focus:ring-pink-400 bg-pink-50" 
                        placeholder="Add comments about manual adjustments..." 
                      />
                    </div>
                    
                    <div className="flex gap-3 sticky bottom-0 py-2 bg-white/80 backdrop-blur border-t border-pink-100">
                      <button 
                        onClick={saveDraft} 
                        disabled={saving || !dirty} 
                        className="px-5 py-2 rounded-lg bg-green-600 disabled:opacity-40 text-white font-semibold text-sm shadow hover:bg-green-700"
                      >
                        {saving ? 'Saving…':'Save Changes'}
                      </button>
                      <button 
                        onClick={()=> safeChange(()=> { setTab('summary') })} 
                        className="px-5 py-2 rounded-lg bg-gray-100 text-gray-700 font-semibold text-sm hover:bg-gray-200"
                      >
                        Exit Edit
                      </button>
                      {dirty && <div className="text-[11px] text-pink-600 self-center">Unsaved changes</div>}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}