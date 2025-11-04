import React, { useState, useEffect, useRef } from 'react'
import { useQuiz } from '../contexts/QuizContext'
import { useClassData } from '../contexts/ClassDataContext'

export default function QuizBuilder() {
  const { 
    saveQuiz, 
    deleteQuiz, 
    deployQuiz, 
    archiveQuiz, 
    savedQuizzes,
    deployedQuizzes,
    isQuizActive
  } = useQuiz()
  
  
  // Factory for a truly blank new quiz (no preloaded textual content)
  const makeBlankQuiz = () => ({
    id: null,
    name: '',
    description: '',
    questions: [],
    questionOrder: 'fixed',
    instructions: '',
    passPercentage: 60,
    passMessage: 'Great job! You passed the quiz. Keep up the good work!',
    failMessage: "Good effort! Review the material and try again—you've got this!",
    maxAttempts: 1,
    timeMode: 'total',
    totalTimeMinutes: 60,
    perQuestionSeconds: 60,
    activationHours: 5,
    allowSkip: true,
    allowGoBack: true,
    activated: false,
    deployedTo: null,
    deployedAt: null,
  })
  const [currentQuiz, setCurrentQuiz] = useState(makeBlankQuiz)
  
  // Debug: Log current quiz questions when they change
  useEffect(() => {
    if (currentQuiz.questions && currentQuiz.questions.length > 0) {
      console.log('QuizBuilder: Current quiz questions:', currentQuiz.questions.map(q => ({
        id: q.id,
        question: q.question,
        correctIndex: q.correctIndex,
        correctIndexes: q.correctIndexes,
        options: q.options
      })))
    }
  }, [currentQuiz.questions])
  const [currentStep, setCurrentStep] = useState('basic')
  // Removed deploy status modal per request; deploy directly from the list button
  const [showQuizList, setShowQuizList] = useState(false)
  // NEW: snapshot of quiz when entering edit mode
  const [editingOriginal, setEditingOriginal] = useState(null)
  const isEditing = !!editingOriginal
  const builderRef = useRef(null)

  // Quiz expiry is now handled by Firebase real-time listeners
  // No need for localStorage-based expiry checking

  // While editing, block clicks outside the Quiz Builder area to prevent unintended navigation
  useEffect(() => {
    if (!isEditing) return
    function interceptOutsideClicks(e) {
      if (!builderRef.current) return
      if (!builderRef.current.contains(e.target)) {
        e.stopPropagation()
        e.preventDefault()
      }
    }
    document.addEventListener('click', interceptOutsideClicks, true)
    return () => document.removeEventListener('click', interceptOutsideClicks, true)
  }, [isEditing])
  
  // Question creation states
  const [qType, setQType] = useState('mc')
  const [qText, setQText] = useState('')
  const [mcOptions, setMcOptions] = useState(['', '', '', ''])
  const [mcCorrect, setMcCorrect] = useState(0)
  const [mcAllowMulti, setMcAllowMulti] = useState(false)
  const [mcCorrectIndexes, setMcCorrectIndexes] = useState([])
  const [essayAnswer, setEssayAnswer] = useState('')
  const [points, setPoints] = useState(1)

  // Quiz data is now managed by Firebase - no localStorage needed

  // Auto-deactivation check
  useEffect(() => {
    if (!currentQuiz.activated || !currentQuiz.deployedAt) return

    const checkExpiry = () => {
      const deployedAt = new Date(currentQuiz.deployedAt)
      const activationHours = currentQuiz.activationHours || 24
      const expiryTime = new Date(deployedAt.getTime() + (activationHours * 60 * 60 * 1000))
      const now = new Date()

      if (now >= expiryTime) {
        setCurrentQuiz(c => ({ ...c, activated: false, deployedTo: null, deployedAt: null }))
      }
    }

    // Check immediately
    checkExpiry()

    // Check every minute
    const interval = setInterval(checkExpiry, 60000)
    return () => clearInterval(interval)
  }, [currentQuiz.activated, currentQuiz.deployedAt, currentQuiz.activationHours])

  function addQuestion() {
    const trimmed = qText.trim()
    if (!trimmed) return
    
    if (qType === 'mc') {
      const options = mcOptions.map(o => o.trim()).filter(Boolean)
      if (options.length < 2) {
        alert('Please provide at least 2 options for multiple choice questions.')
        return
      }
      const correct = mcCorrect < options.length ? mcCorrect : 0
      const selectedIndexes = mcAllowMulti ? mcCorrectIndexes.filter(i => i < options.length) : [correct]
      if (mcAllowMulti && selectedIndexes.length === 0) {
        alert('Select at least one correct answer.')
        return
      }
      const question = { 
        id: `${Date.now()}`, 
        type: 'mc', 
        question: trimmed, 
        options, 
        points: Number(points) || 1 
      }
      
      // Store correct answer(s) based on whether multiple answers are allowed
      if (mcAllowMulti) {
        // Multiple correct answers: store as array
        question.correctIndexes = selectedIndexes
        console.log('QuizBuilder: Storing multiple correct answers:', selectedIndexes)
      } else {
        // Single correct answer: store as single index
        question.correctIndex = selectedIndexes[0] ?? 0
        console.log('QuizBuilder: Storing single correct answer:', question.correctIndex)
      }
      console.log('QuizBuilder: Final question object:', question)
      setCurrentQuiz(prev => ({ ...prev, questions: [...prev.questions, question] }))
    } else {
      const words = essayAnswer.trim() ? essayAnswer.trim().split(/\s+/).length : 0
      if (words > 25) {
        alert('Essay answer key cannot exceed 25 words.')
        return
      }
      const question = { 
        id: `${Date.now()}`, 
        type: 'essay', 
        question: trimmed, 
        maxWords: 25, 
        answerKey: essayAnswer.trim(), 
        points: Number(points) || 1 
      }
      setCurrentQuiz(prev => ({ ...prev, questions: [...prev.questions, question] }))
    }
    
    // Clear form
    setQText('')
    setEssayAnswer('')
    setMcOptions(['', '', '', ''])
    setMcCorrect(0)
    setPoints(1)
  }

  function removeQuestion(id) {
    setCurrentQuiz(prev => ({ ...prev, questions: prev.questions.filter(q => q.id !== id) }))
  }

  function editQuestion(q) {
    // Load question into the creation form and remove it from the list.
    try {
      setQType(q.type === 'essay' ? 'essay' : 'mc')
      setQText(q.question || '')
      setPoints(Number(q.points) || 1)
      if (q.type === 'mc') {
        const opts = Array.isArray(q.options) && q.options.length ? q.options : ['', '', '', '']
        setMcOptions(opts)
        if (Array.isArray(q.correctIndexes) && q.correctIndexes.length > 0) {
          // Multiple correct answers
          setMcAllowMulti(true)
          setMcCorrectIndexes(q.correctIndexes)
          setMcCorrect(q.correctIndexes[0] ?? 0)
        } else {
          // Single correct answer
          setMcAllowMulti(false)
          setMcCorrect(typeof q.correctIndex === 'number' ? q.correctIndex : 0)
          setMcCorrectIndexes([])
        }
        setEssayAnswer('')
      } else {
        setEssayAnswer(q.answerKey || '')
        setMcOptions(['', '', '', ''])
        setMcCorrect(0)
      }
      // Remove the original so saving creates the updated version at the top
      setCurrentQuiz(prev => ({ ...prev, questions: prev.questions.filter(x => x.id !== q.id) }))
      // Jump user to the Question Creation step
      setCurrentStep('questions')
    } catch (e) {
      console.error('Failed to load question for editing', e)
    }
  }

  async function saveQuizToFirebase() {
    if (!currentQuiz.name.trim()) {
      alert('Please enter a quiz name.')
      return
    }
    
    // Check for duplicate names
    const existingQuiz = savedQuizzes.find(q => q.name.toLowerCase() === currentQuiz.name.toLowerCase())
    if (existingQuiz && existingQuiz.id !== currentQuiz.id) {
      alert('A quiz with this name already exists. Please choose a different name.')
      return
    }
    
    if (currentQuiz.questions.length === 0) {
      alert('Please add at least one question to the quiz.')
      return
    }
    
    const quizToSave = {
      ...currentQuiz,
      id: currentQuiz.id || `${Date.now()}`,
      status: 'saved',
      savedAt: new Date().toISOString()
    }
    
    // Save to Firebase
    console.log('Attempting to save quiz:', quizToSave)
    const savedId = await saveQuiz(quizToSave)
    if (savedId) {
      // Reset current quiz
      setCurrentQuiz(makeBlankQuiz())
      // After saving (new or edit) return user to Saved Quizzes list per new requirement
      setShowQuizList(true)
      setEditingOriginal(null)
      // Ensure we default back to basic step for next creation session
      setCurrentStep('basic')
      
      alert('Quiz saved successfully!')
    } else {
      console.error('Failed to save quiz - no ID returned')
      alert('Failed to save quiz. Please check the console for error details and try again.')
    }
  }

  function loadQuiz(quiz) {
    // Load quiz for editing and switch to Create New Quiz view
    const snapshot = JSON.parse(JSON.stringify(quiz))
    setCurrentQuiz(snapshot)
    setEditingOriginal(snapshot)
    setCurrentStep('basic')
    setShowQuizList(false) // lock into create mode
  }

  function cancelEditing() {
    if (!editingOriginal) return
    let changed = false
    try { changed = JSON.stringify(editingOriginal) !== JSON.stringify(currentQuiz) } catch {}
    if (changed) {
      const confirmDiscard = window.confirm('Discard unsaved changes and revert?')
      if (!confirmDiscard) return
    }
    // Clear form instead of reverting to previously edited quiz
    setCurrentQuiz(makeBlankQuiz())
    setEditingOriginal(null)
    setShowQuizList(false) // remain in create mode with cleared form
  }


  return (
    <div className="min-h-screen bg-pink-50 py-10" ref={builderRef}>
      <div className="max-w-6xl mx-auto px-4 grid grid-cols-1 md:grid-cols-4 gap-4 sm:gap-5 md:gap-6">
        <aside className="md:col-span-1 md:sticky md:top-4 self-start">
          <div className="rounded-2xl p-6 shadow-lg border border-pink-200 bg-white/90 backdrop-blur-sm">
            <div className="text-lg font-bold text-pink-700 mb-4">Quiz Builder</div>
            
            {/* Main Navigation */}
            <div className="space-y-2 mb-6">
              <button
                disabled={isEditing}
                onClick={() => {
                  if (!isEditing) {
                    // Always start with a fresh blank quiz and cleared form state
                    setCurrentQuiz(makeBlankQuiz())
                    setQType('mc')
                    setQText('')
                    setMcOptions(['', '', '', ''])
                    setMcCorrect(0)
                    setEssayAnswer('')
                    setPoints(1)
                    setShowQuizList(false)
                    setCurrentStep('basic')
                    setEditingOriginal(null)
                  }
                }}
                className={`flex items-center gap-3 w-full text-left px-4 py-3 rounded-xl text-sm font-bold transition-all duration-200 ${
                  !showQuizList
                    ? 'bg-gradient-to-r from-pink-600 to-pink-700 text-white shadow-lg transform scale-105'
                    : 'bg-white/60 text-pink-700 border border-pink-200 hover:bg-white hover:shadow-md hover:border-pink-300'
                } ${isEditing ? 'opacity-70 cursor-not-allowed' : ''}`}
                style={!showQuizList ? { textShadow: '0 1px 3px rgba(0,0,0,0.3)' } : {}}
              >
                <span className="text-lg">📝</span> Create New Quiz
              </button>
              <button
                disabled={isEditing}
                onClick={() => { if (!isEditing) setShowQuizList(true) }}
                className={`flex items-center gap-3 w-full text-left px-4 py-3 rounded-xl text-sm font-bold transition-all duration-200 ${
                  showQuizList
                    ? 'bg-gradient-to-r from-pink-600 to-pink-700 text-white shadow-lg transform scale-105'
                    : 'bg-white/60 text-pink-700 border border-pink-200 hover:bg-white hover:shadow-md hover:border-pink-300'
                } ${isEditing ? 'opacity-40 cursor-not-allowed pointer-events-none' : ''}`}
                style={showQuizList ? { textShadow: '0 1px 3px rgba(0,0,0,0.3)' } : {}}
                title={isEditing ? 'Finish editing (Save or Cancel) to view Saved Quizzes' : ''}
              >
                <span className="text-lg">📚</span> Saved Quizzes ({savedQuizzes.length})
              </button>
              {isEditing && (
                <div className="mt-2 text-[11px] text-yellow-700 bg-yellow-50 border border-yellow-200 rounded-lg p-2 font-medium">
                  Editing lock active. Save or Cancel to navigate.
                </div>
              )}
            </div>

            {/* Sidebar step buttons removed per request */}

            {/* Save Quiz Button */}
            {!showQuizList && (
              <div className="mt-6 pt-4 border-t border-pink-200">
                <button 
                  onClick={saveQuizToFirebase} 
                  className="w-full px-4 py-3 rounded-xl font-medium shadow-lg transition-all duration-200 bg-gradient-to-r from-green-500 to-green-600 text-white hover:from-green-600 hover:to-green-700"
                >
                  💾 Save Quiz
                </button>
              </div>
            )}

          </div>
        </aside>

        <main className="md:col-span-3">
          {/* Step progress header (sticky on small/medium) */}
          {!showQuizList && (
            <div className="sticky top-0 z-20 -mt-2 mb-4 -mx-4 px-4 py-3 bg-white/80 backdrop-blur-sm rounded-b-xl lg:static lg:bg-transparent lg:backdrop-blur-0 lg:mx-0 lg:px-0 lg:py-0">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: 'basic', label: 'Basic' },
                  { id: 'questions', label: 'Questions' },
                  { id: 'testSettings', label: 'Settings' }
                ].map(s => (
                  <button
                    key={s.id}
                    onClick={() => setCurrentStep(s.id)}
                    className={`px-3 py-1.5 rounded-full text-sm font-semibold transition-colors border ${
                      currentStep === s.id
                        ? 'bg-pink-600 text-white border-pink-600 shadow'
                        : 'bg-white text-pink-700 border-pink-200 hover:bg-pink-50'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          {editingOriginal && !showQuizList && currentQuiz.id && (
            <div className="mb-6 flex items-center justify-between gap-4 p-4 rounded-xl border-2 border-yellow-300 bg-yellow-50 shadow-sm">
              <div className="text-sm font-semibold text-yellow-800 flex items-center gap-2">
                <span>✏️</span>
                <span>Editing: <span className="font-bold">{editingOriginal.name || 'Untitled Quiz'}</span></span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={cancelEditing}
                  className="px-4 py-2 rounded-lg bg-white text-yellow-800 border-2 border-yellow-300 hover:bg-yellow-100 text-xs font-semibold transition-colors"
                >
                  ✖️ Cancel Editing
                </button>
              </div>
            </div>
          )}
          {showQuizList ? (
            <QuizListSection 
              savedQuizzes={savedQuizzes}
              onLoadQuiz={loadQuiz}
              onDeleteQuiz={async (quizId) => {
                const confirmed = window.confirm('Are you sure you want to delete this quiz? This action cannot be undone.')
                if (!confirmed) return
                
                const success = await deleteQuiz(quizId)
                if (!success) {
                  alert('Failed to delete quiz. Please try again.')
                }
              }}
              deployQuizFn={deployQuiz}
              onDeactivateQuiz={async (quiz) => {
                // Direct deactivation using Firebase
                console.log('Debug - Deactivating quiz:', quiz.name, 'ID:', quiz.id)
                
                const success = await archiveQuiz(quiz.id)
                if (success) {
                  console.log('Quiz deactivated successfully')
                } else {
                  alert('Failed to deactivate quiz. Please try again.')
                }
              }}
            />
          ) : currentStep === 'basic' && (
            <section className="rounded-2xl p-6 sm:p-8 shadow-lg border border-pink-200 bg-white/95 backdrop-blur-sm">
              <div className="flex items-center gap-3 mb-6">
                <span className="text-2xl">⚙️</span>
                <h2 className="text-2xl font-bold text-pink-700">Basic Settings</h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                <div className="space-y-2 md:col-span-2">
                  <label className="text-sm font-semibold text-pink-700">Quiz Name</label>
                  <input 
                    value={currentQuiz.name} 
                    onChange={e => setCurrentQuiz(c => ({ ...c, name: e.target.value }))} 
                    className="w-full rounded-xl p-4 bg-white border-2 border-pink-200 focus:outline-none focus:ring-4 focus:ring-pink-100 focus:border-pink-400 transition-all duration-200 text-gray-800" 
                    placeholder="Enter quiz name"
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <label className="text-sm font-semibold text-pink-700">Quiz Description/Instruction</label>
                  <textarea 
                    value={currentQuiz.description || currentQuiz.instructions || ''} 
                    onChange={e => setCurrentQuiz(c => ({ ...c, description: e.target.value, instructions: e.target.value }))} 
                    className="w-full rounded-xl p-4 bg-white border-2 border-pink-200 focus:outline-none focus:ring-4 focus:ring-pink-100 focus:border-pink-400 transition-all duration-200 text-gray-800 resize-none" 
                    rows={5} 
                    placeholder="Enter quiz description and instructions"
                  />
                </div>
                {/* Removed per request: in-section Save Settings (use green Save Quiz button in sidebar) */}
              </div>
            </section>
          )}

          {!showQuizList && currentStep === 'questions' && (
            <section className="rounded-2xl p-6 sm:p-8 shadow-lg border border-pink-200 bg-white/95 backdrop-blur-sm">
              <div className="flex items-center justify-between gap-3 mb-6">
                <span className="text-2xl">❓</span>
                <h2 className="text-2xl font-bold text-pink-700 flex-1">Question Creation</h2>
                <span className="hidden md:inline text-xs px-2 py-1 rounded-full bg-pink-50 text-pink-700 border border-pink-200">{qType === 'mc' ? 'Multiple Choice' : 'Essay'}</span>
              </div>
              {/* Type tabs */}
              <div className="flex gap-3 mb-4 flex-nowrap">
                <button onClick={() => setQType('mc')} className={`flex-1 min-w-0 justify-center flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold transition-all duration-200 whitespace-normal break-words text-center ${
                  qType === 'mc' 
                    ? 'bg-gradient-to-r from-pink-600 to-pink-700 text-white shadow-lg transform scale-105' 
                    : 'bg-white text-pink-700 border-2 border-pink-200 hover:bg-pink-50 hover:border-pink-300'
                }`}
                style={qType === 'mc' ? { textShadow: '0 1px 3px rgba(0,0,0,0.3)' } : {}}>
                  <span>🔘</span> Multiple Choice
                </button>
                <button onClick={() => setQType('essay')} className={`flex-1 min-w-0 justify-center flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold transition-all duration-200 whitespace-normal break-words text-center ${
                  qType === 'essay' 
                    ? 'bg-gradient-to-r from-pink-600 to-pink-700 text-white shadow-lg transform scale-105' 
                    : 'bg-white text-pink-700 border-2 border-pink-200 hover:bg-pink-50 hover:border-pink-300'
                }`}
                style={qType === 'essay' ? { textShadow: '0 1px 3px rgba(0,0,0,0.3)' } : {}}>
                  <span>📝</span> Short Essay (25 words max)
                </button>
              </div>

              {qType === 'mc' && (
                <div className="mb-6 p-3 rounded-lg border bg-white inline-flex items-center gap-3">
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" className="text-pink-600 w-4 h-4" checked={mcAllowMulti} onChange={e => { setMcAllowMulti(e.target.checked); if (!e.target.checked) setMcCorrectIndexes([]) }} />
                    <span className="text-pink-700 font-medium">Allow multiple correct answers</span>
                  </label>
                  <span className="text-xs text-gray-500">When enabled, use checkboxes to mark correct options.</span>
                </div>
              )}

              <div className="space-y-6">
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-pink-700">Question</label>
                  <textarea 
                    value={qText} 
                    onChange={e => setQText(e.target.value)} 
                    className="w-full rounded-xl p-4 bg-white border-2 border-pink-200 focus:outline-none focus:ring-4 focus:ring-pink-100 focus:border-pink-400 transition-all duration-200 text-gray-800 resize-none" 
                    rows={3} 
                    placeholder="Enter the question"
                  />
                  <div className="text-xs text-gray-500">Tip: Write concise, unambiguous questions.</div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center flex-wrap gap-3">
                    <span className="text-sm font-semibold text-pink-700">POINTS:</span>
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-pink-700">Correct:</span>
                      <input 
                        type="number" 
                        min="0" 
                        value={points} 
                        onChange={e => setPoints(e.target.value)} 
                        className="rounded-lg p-3 bg-white border-2 border-pink-200 focus:outline-none focus:ring-2 focus:ring-pink-100 focus:border-pink-400 w-20 text-center font-medium" 
                      />
                    </div>
                    {qType === 'mc' && (
                      <>
                        <span className="text-pink-400">/</span>
                        <div className="flex items-center gap-2">
                          <span className="text-sm text-pink-700">Incorrect:</span>
                          <input 
                            type="number" 
                            value={0} 
                            disabled 
                            className="rounded-lg p-3 bg-gray-100 border-2 border-gray-200 w-20 text-center font-medium text-gray-500" 
                          />
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {qType === 'mc' ? (
                  <div className="space-y-4">
                    <label className="text-sm font-semibold text-pink-700">Answers</label>
                    <div className="space-y-3">
                      {mcOptions.map((opt, idx) => (
                        <div key={idx} className="flex flex-row items-center gap-2 p-3 bg-white rounded-lg border-2 border-pink-200 hover:border-pink-300 transition-all duration-200 flex-nowrap">
                          {mcAllowMulti ? (
                            <input 
                              type="checkbox" 
                              checked={mcCorrectIndexes.includes(idx)} 
                              onChange={e => setMcCorrectIndexes(prev => e.target.checked ? [...new Set([...prev, idx])] : prev.filter(i => i !== idx))} 
                              className="text-pink-600 w-5 h-5"
                            />
                          ) : (
                            <input 
                              type="radio" 
                              name="mc-correct" 
                              checked={mcCorrect === idx} 
                              onChange={() => setMcCorrect(idx)} 
                              className="text-pink-600 w-5 h-5"
                            />
                          )}
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-pink-100 text-pink-700 text-xs font-bold border border-pink-200">{String.fromCharCode(65 + idx)}</span>
                          </div>
                          <input 
                            value={opt} 
                            onChange={e => setMcOptions(arr => arr.map((v, i) => i === idx ? e.target.value : v))} 
                            className="flex-1 min-w-0 rounded-lg p-3 bg-white border-2 border-pink-200 focus:outline-none focus:ring-2 focus:ring-pink-100 focus:border-pink-400 transition-all duration-200 text-gray-800" 
                            placeholder={`Answer ${String.fromCharCode(65 + idx)}`} 
                          />
                          {mcOptions.length > 2 && (
                            <button 
                              onClick={() => setMcOptions(arr => arr.filter((_, i) => i !== idx))} 
                              className="px-3 py-2 rounded-lg bg-red-500 text-white text-sm font-medium hover:bg-red-600 transition-all duration-200 flex-shrink-0"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      ))}
                      <div className="pt-2 flex items-center justify-between">
                        <div className={`text-xs ${mcOptions.filter(o => o.trim()).length < 2 ? 'text-red-600' : 'text-gray-500'}`}>
                          {mcOptions.filter(o => o.trim()).length < 2 ? 'Add at least two options and select the correct answer.' : 'Select the correct answer with the radio button.'}
                        </div>
                        <button 
                          onClick={() => setMcOptions(arr => arr.length < 8 ? [...arr, ''] : arr)} 
                          className="px-4 py-2 rounded-lg bg-white text-pink-700 border-2 border-pink-200 hover:bg-pink-50 hover:border-pink-300 transition-all duration-200 font-medium"
                        >
                          + Add answer
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="text-sm font-semibold text-pink-700">Teacher's Reference Answer (for AI checking)</label>
                    <textarea 
                      value={essayAnswer} 
                      onChange={e => setEssayAnswer(e.target.value)} 
                      className={`w-full rounded-xl p-4 bg-white border-2 focus:outline-none focus:ring-4 focus:ring-pink-100 focus:border-pink-400 transition-all duration-200 text-gray-800 resize-none ${
                        essayAnswer.trim() && essayAnswer.trim().split(/\s+/).length > 25 
                          ? 'border-red-300 bg-red-50' 
                          : 'border-pink-200'
                      }`}
                      rows={3} 
                      placeholder="Enter the expected answer (AI will compare student answers with this)"
                    />
                    <div className="flex items-center justify-between text-sm">
                      <div className={`${
                        essayAnswer.trim() && essayAnswer.trim().split(/\s+/).length > 25 
                          ? 'text-red-500' 
                          : 'text-pink-600'
                      }`}>
                        Words: {essayAnswer.trim() ? essayAnswer.trim().split(/\s+/).length : 0}/25
                      </div>
                      {essayAnswer.trim() && essayAnswer.trim().split(/\s+/).length > 25 && (
                        <div className="text-red-500 font-medium flex items-center gap-1">
                          <span>⚠️</span> Exceeds 25 words
                        </div>
                      )}
                    </div>
                    <div className="text-xs text-gray-500">
                      💡 AI will check student answers for semantic similarity with this reference answer
                    </div>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row justify-end gap-3 pt-4">
                  <button 
                    onClick={() => { addQuestion(); setQText(''); setMcOptions(['', '', '', '']); setMcCorrect(0); setEssayAnswer(''); setPoints(1); }} 
                    className="w-full sm:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-pink-600 to-pink-700 text-white font-bold shadow-lg hover:from-pink-700 hover:to-pink-800 hover:shadow-xl transition-all duration-200 sm:transform sm:hover:scale-105"
                    style={{ textShadow: '0 1px 3px rgba(0,0,0,0.3)' }}
                  >
                    ➕ Add question
                  </button>
                </div>
              </div>

              <div className="mt-8 p-6 bg-pink-50 rounded-xl border border-pink-200">
                <h3 className="text-lg font-semibold text-pink-700 mb-4 flex items-center gap-2">
                  <span>📝</span> Existing Questions ({currentQuiz.questions.length})
                </h3>
                <div className="space-y-3">
                  {currentQuiz.questions.map(q => (
                    <div key={q.id} className="p-4 rounded-lg bg-white border-2 border-pink-200 hover:border-pink-300 transition-all duration-200">
                      {/* Desktop/Tablet Layout: Side-by-side */}
                      <div className="hidden md:flex md:items-start md:justify-between md:gap-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                              q.type === 'mc' 
                                ? 'bg-blue-100 text-blue-700' 
                                : 'bg-green-100 text-green-700'
                            }`}>
                              {q.type === 'mc' ? '🔘 Multiple Choice' : '📝 Essay'}
                            </span>
                            {q.type === 'mc' && Array.isArray(q.correctIndexes) && q.correctIndexes.length > 0 && (
                              <span className="px-2 py-1 rounded-full text-[10px] font-semibold bg-purple-100 text-purple-700 border border-purple-200">Multiple answers</span>
                            )}
                            <span className="text-sm text-pink-600 font-medium">{q.points ?? 0} points</span>
                          </div>
                          <div className="text-sm text-gray-800 font-medium mb-2">{q.question}</div>
                          {q.type === 'mc' && (
                            <div className="space-y-1">
                              {q.options.map((o, i) => {
                                const isMulti = Array.isArray(q.correctIndexes) && q.correctIndexes.length > 0
                                const isCorrect = isMulti ? q.correctIndexes.includes(i) : i === q.correctIndex
                                return (
                                  <div key={i} className="flex items-center gap-2 text-sm">
                                    <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                                      isCorrect 
                                        ? 'bg-green-500 border-green-500' 
                                        : 'border-gray-300'
                                    }`}>
                                      {isCorrect && <span className="text-white text-xs">✓</span>}
                                    </span>
                                    <span className={isCorrect ? 'text-green-700 font-medium' : 'text-gray-600'}>
                                      {o}
                                    </span>
                                  </div>
                                )
                              })}
                            </div>
                          )}
                          {q.type === 'essay' && (
                            <div className="text-xs text-gray-600">
                              Max words: {q.maxWords}{q.answerKey ? ` • Answer key: ${q.answerKey}` : ''}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button 
                            onClick={() => editQuestion(q)} 
                            className="px-3 py-2 rounded-lg bg-pink-600 text-white text-sm font-medium hover:bg-pink-700 transition-all duration-200"
                          >
                            ✏️ Edit
                          </button>
                          <button 
                            onClick={() => removeQuestion(q.id)} 
                            className="px-3 py-2 rounded-lg bg-red-500 text-white text-sm font-medium hover:bg-red-600 transition-all duration-200"
                          >
                            🗑️ Delete
                          </button>
                        </div>
                      </div>

                      {/* Mobile Layout: Buttons below content */}
                      <div className="md:hidden">
                        <div className="mb-4">
                          <div className="flex items-center gap-2 mb-2">
                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                              q.type === 'mc' 
                                ? 'bg-blue-100 text-blue-700' 
                                : 'bg-green-100 text-green-700'
                            }`}>
                              {q.type === 'mc' ? '🔘 Multiple Choice' : '📝 Essay'}
                            </span>
                            {q.type === 'mc' && Array.isArray(q.correctIndexes) && q.correctIndexes.length > 0 && (
                              <span className="px-2 py-1 rounded-full text-[10px] font-semibold bg-purple-100 text-purple-700 border border-purple-200">Multiple answers</span>
                            )}
                            <span className="text-sm text-pink-600 font-medium">{q.points ?? 0} points</span>
                          </div>
                          <div className="text-sm text-gray-800 font-medium mb-2">{q.question}</div>
                          {q.type === 'mc' && (
                            <div className="space-y-1">
                              {q.options.map((o, i) => {
                                const isMulti = Array.isArray(q.correctIndexes) && q.correctIndexes.length > 0
                                const isCorrect = isMulti ? q.correctIndexes.includes(i) : i === q.correctIndex
                                return (
                                  <div key={i} className="flex items-center gap-2 text-sm">
                                    <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                                      isCorrect 
                                        ? 'bg-green-500 border-green-500' 
                                        : 'border-gray-300'
                                    }`}>
                                      {isCorrect && <span className="text-white text-xs">✓</span>}
                                    </span>
                                    <span className={isCorrect ? 'text-green-700 font-medium' : 'text-gray-600'}>
                                      {o}
                                    </span>
                                  </div>
                                )
                              })}
                            </div>
                          )}
                          {q.type === 'essay' && (
                            <div className="text-xs text-gray-600">
                              Max words: {q.maxWords}{q.answerKey ? ` • Answer key: ${q.answerKey}` : ''}
                            </div>
                          )}
                        </div>
                        {/* Mobile Action Bar - Rectangular buttons below content */}
                        <div className="flex items-center justify-center gap-3 pt-3 border-t border-pink-100">
                          <button 
                            onClick={() => editQuestion(q)} 
                            className="flex-1 px-4 py-2.5 rounded-lg bg-pink-600 text-white text-sm font-semibold hover:bg-pink-700 transition-all duration-200 shadow-sm"
                          >
                            ✏️ Edit
                          </button>
                          <button 
                            onClick={() => removeQuestion(q.id)} 
                            className="flex-1 px-4 py-2.5 rounded-lg bg-red-500 text-white text-sm font-semibold hover:bg-red-600 transition-all duration-200 shadow-sm"
                          >
                            🗑️ Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                  {currentQuiz.questions.length === 0 && (
                    <div className="text-center py-8 text-gray-500">
                      <div className="text-4xl mb-2">📝</div>
                      <div className="text-sm">No questions yet. Create your first question above!</div>
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          {!showQuizList && currentStep === 'testSettings' && (
            <section className="rounded-2xl p-6 sm:p-8 shadow-lg border border-pink-200 bg-white/95 backdrop-blur-sm">
              <div className="flex items-center gap-3 mb-6">
                <span className="text-2xl">📋</span>
                <h2 className="text-2xl font-bold text-pink-700">Test Settings</h2>
              </div>
              
              {/* Test Sets */}
              <div className="mb-8 p-6 bg-pink-50 rounded-xl border border-pink-200">
                <h3 className="text-lg font-semibold text-pink-700 mb-1 flex items-center gap-2">
                  <span>🔄</span> Test Sets
                </h3>
                <p className="text-xs text-gray-500 mb-4">Choose how questions and answers are ordered.</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <label className="flex items-center gap-4 p-4 bg-white rounded-lg border-2 border-pink-200 hover:border-pink-300 transition-all duration-200 cursor-pointer">
                    <input 
                      type="radio" 
                      checked={currentQuiz.questionOrder === 'fixed'} 
                      onChange={() => setCurrentQuiz(c => ({ ...c, questionOrder: 'fixed' }))} 
                      className="text-pink-600 w-5 h-5"
                    />
                    <div>
                      <div className="font-medium text-pink-700">Fixed order</div>
                      <div className="text-sm text-gray-600">Questions and answers appear as created by teacher</div>
                    </div>
                  </label>
                  <label className="flex items-center gap-4 p-4 bg-white rounded-lg border-2 border-pink-200 hover:border-pink-300 transition-all duration-200 cursor-pointer">
                    <input 
                      type="radio" 
                      checked={currentQuiz.questionOrder === 'shuffled'} 
                      onChange={() => setCurrentQuiz(c => ({ ...c, questionOrder: 'shuffled' }))} 
                      className="text-pink-600 w-5 h-5"
                    />
                    <div>
                      <div className="font-medium text-pink-700">Shuffled order <span className="ml-2 text-[10px] px-2 py-0.5 rounded-full bg-pink-100 text-pink-700 border border-pink-200 align-middle">Recommended</span></div>
                      <div className="text-sm text-gray-600">Questions are randomized</div>
                    </div>
                  </label>
                </div>
              </div>


              {/* Grading and Summary */}
              <div className="mb-8 p-6 bg-pink-50 rounded-xl border border-pink-200">
                <h3 className="text-lg font-semibold text-pink-700 mb-1 flex items-center gap-2">
                  <span>📊</span> Grading & Summary
                </h3>
                <p className="text-xs text-gray-500 mb-4">Define pass criteria and feedback messages.</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                  <div className="space-y-2">
                    <label className="text-sm font-semibold text-pink-700">Passing Percentage (%)</label>
                    <input 
                      type="number" 
                      min="0" 
                      max="100" 
                      value={currentQuiz.passPercentage === 0 ? '' : currentQuiz.passPercentage} 
                      onChange={e => {
                        const raw = e.target.value
                        if (raw === '') { setCurrentQuiz(c => ({ ...c, passPercentage: 0 })) ; return }
                        const n = Math.min(100, Math.max(0, Number(raw)))
                        setCurrentQuiz(c => ({ ...c, passPercentage: n }))
                      }} 
                      className="w-full rounded-xl p-4 bg-white border-2 border-pink-200 focus:outline-none focus:ring-4 focus:ring-pink-100 focus:border-pink-400 transition-all duration-200 text-gray-800" 
                    />
                    <div className="text-xs text-gray-500">Students need at least {currentQuiz.passPercentage || 0}% to pass.</div>
                  </div>
                </div>
                <div className="mt-6 space-y-4">
                  <div className="space-y-2">
                    <label className="text-sm font-semibold text-pink-700">Passing Message</label>
                    <textarea 
                      value={currentQuiz.passMessage} 
                      onChange={e => setCurrentQuiz(c => ({ ...c, passMessage: e.target.value }))} 
                      className="w-full rounded-xl p-4 bg-white border-2 border-pink-200 focus:outline-none focus:ring-4 focus:ring-pink-100 focus:border-pink-400 transition-all duration-200 text-gray-800 resize-none" 
                      rows={2} 
                      placeholder="Message shown when student passes"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-semibold text-pink-700">Failing Message</label>
                    <textarea 
                      value={currentQuiz.failMessage} 
                      onChange={e => setCurrentQuiz(c => ({ ...c, failMessage: e.target.value }))} 
                      className="w-full rounded-xl p-4 bg-white border-2 border-pink-200 focus:outline-none focus:ring-4 focus:ring-pink-100 focus:border-pink-400 transition-all duration-200 text-gray-800 resize-none" 
                      rows={2} 
                      placeholder="Message shown when student fails"
                    />
                  </div>
                </div>
              </div>

              {/* Attempt Settings */}
              <div className="mb-8 p-6 bg-pink-50 rounded-xl border border-pink-200">
                <h3 className="text-lg font-semibold text-pink-700 mb-1 flex items-center gap-2">
                  <span>🔄</span> Attempt Settings
                </h3>
                <p className="text-xs text-gray-500 mb-4">Control how many times a student can attempt the quiz.</p>
                <div className="space-y-4">
                  <div className="p-4 bg-white rounded-lg border-2 border-pink-200">
                    <label className="text-sm font-semibold text-pink-700 mb-2 block">Maximum Attempts</label>
                    <div className="flex items-center gap-4">
                      <input 
                        type="number" 
                        min="1" 
                        max="10" 
                      value={currentQuiz.maxAttempts === 0 ? '' : currentQuiz.maxAttempts} 
                      onChange={e => {
                        const raw = e.target.value
                        if (raw === '') { setCurrentQuiz(c => ({ ...c, maxAttempts: 0 })) ; return }
                        const n = Math.min(10, Math.max(1, Number(raw)))
                        setCurrentQuiz(c => ({ ...c, maxAttempts: n }))
                      }} 
                        className="rounded-lg p-3 bg-white border-2 border-pink-200 focus:outline-none focus:ring-2 focus:ring-pink-100 focus:border-pink-400 w-24 text-center" 
                      />
                      <span className="text-sm text-pink-700">attempts allowed</span>
                    </div>
                    <div className="text-xs text-gray-500 mt-2">
                      Students can retake this quiz up to {currentQuiz.maxAttempts} time{currentQuiz.maxAttempts !== 1 ? 's' : ''}
                    </div>
                  </div>
                </div>
              </div>

              {/* Time Settings */}
              <div className="mb-8 p-6 bg-pink-50 rounded-xl border border-pink-200">
                <h3 className="text-lg font-semibold text-pink-700 mb-1 flex items-center gap-2">
                  <span>⏰</span> Time Settings
                </h3>
                <p className="text-xs text-gray-500 mb-4">Pick one timing mode for the quiz.</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 auto-rows-auto">
                  <div className="p-4 bg-white rounded-lg border-2 border-pink-200 hover:border-pink-300 transition-all duration-200 min-w-0">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input 
                        type="radio" 
                        checked={currentQuiz.timeMode === 'total'} 
                        onChange={() => setCurrentQuiz(c => ({ ...c, timeMode: 'total' }))} 
                        className="text-pink-600 w-5 h-5"
                      />
                      <div className="flex-1">
                        <div className="font-semibold text-pink-700 text-base leading-snug break-words">Complete within</div>
                        {currentQuiz.timeMode === 'total' && (
                          <div className="mt-2 grid grid-cols-[auto_auto] items-center gap-x-2 gap-y-2">
                            <input 
                              type="number" 
                              min="1" 
                              value={currentQuiz.totalTimeMinutes === 0 ? '' : currentQuiz.totalTimeMinutes} 
                              onChange={e => {
                                const raw = e.target.value
                                if (raw === '') { setCurrentQuiz(c => ({ ...c, totalTimeMinutes: 0 })) ; return }
                                const n = Math.max(1, Number(raw) || 1)
                                setCurrentQuiz(c => ({ ...c, totalTimeMinutes: n }))
                              }} 
                              className="rounded-lg px-3 py-2 bg-white border-2 border-pink-200 focus:outline-none focus:ring-2 focus:ring-pink-100 focus:border-pink-400 w-24 text-center" 
                            />
                            <span className="text-sm text-pink-700">minutes</span>
                          </div>
                        )}
                      </div>
                    </label>
                  </div>
                  
                  <div className="p-4 bg-white rounded-lg border-2 border-pink-200 hover:border-pink-300 transition-all duration-200 min-w-0">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input 
                        type="radio" 
                        checked={currentQuiz.timeMode === 'perQuestion'} 
                        onChange={() => setCurrentQuiz(c => ({ ...c, timeMode: 'perQuestion' }))} 
                        className="text-pink-600 w-5 h-5"
                      />
                      <div className="flex-1">
                        <div className="font-semibold text-pink-700 text-base leading-snug break-words">Per-question limit</div>
                        {currentQuiz.timeMode === 'perQuestion' && (
                          <div className="mt-2 grid grid-cols-[auto_auto] items-center gap-x-2 gap-y-2">
                            <input 
                              type="number" 
                              min="10" 
                              value={currentQuiz.perQuestionSeconds === 0 ? '' : currentQuiz.perQuestionSeconds} 
                              onChange={e => {
                                const raw = e.target.value
                                if (raw === '') { setCurrentQuiz(c => ({ ...c, perQuestionSeconds: 0 })) ; return }
                                const n = Math.max(10, Number(raw) || 10)
                                setCurrentQuiz(c => ({ ...c, perQuestionSeconds: n }))
                              }} 
                              className="rounded-lg px-3 py-2 bg-white border-2 border-pink-200 focus:outline-none focus:ring-2 focus:ring-pink-100 focus:border-pink-400 w-24 text-center" 
                            />
                            <span className="text-sm text-pink-700">seconds</span>
                          </div>
                        )}
                      </div>
                    </label>
                  </div>
                  
                  <div className="p-4 bg-white rounded-lg border-2 border-pink-200 hover:border-pink-300 transition-all duration-200 min-w-0">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input 
                        type="radio" 
                        checked={currentQuiz.timeMode === 'unlimited'} 
                        onChange={() => setCurrentQuiz(c => ({ ...c, timeMode: 'unlimited' }))} 
                        className="text-pink-600 w-5 h-5"
                      />
                        <div className="font-semibold text-pink-700 text-base leading-snug break-words">No time limit</div>
                    </label>
                  </div>
                </div>
                
                <div className="mt-6 p-4 bg-white rounded-lg border-2 border-pink-200">
                  <label className="text-sm font-semibold text-pink-700 mb-2 block">How long is the quiz active? (minutes)</label>
                  <div className="flex items-center gap-2">
                    <input 
                      type="number" 
                      min="1" 
                      value={(currentQuiz.activationHours || 0) === 0 ? '' : Math.round((currentQuiz.activationHours || 0) * 60)} 
                      onChange={e => {
                        const raw = e.target.value
                        if (raw === '') { setCurrentQuiz(c => ({ ...c, activationHours: 0 })) ; return }
                        const minutes = Math.max(1, Number(raw) || 1)
                        const hours = minutes / 60
                        setCurrentQuiz(c => ({ ...c, activationHours: hours }))
                      }} 
                      className="rounded-lg p-3 bg-white border-2 border-pink-200 focus:outline-none focus:ring-2 focus:ring-pink-100 focus:border-pink-400 w-24" 
                    />
                    <span className="text-sm text-pink-700">minutes</span>
                  </div>
                  <div className="text-xs text-gray-500 mt-2">After this time, the quiz will automatically deactivate.</div>
                </div>
              </div>

              {/* Navigation Options */}
              <div className="mb-8 p-6 bg-pink-50 rounded-xl border border-pink-200">
                <h3 className="text-lg font-semibold text-pink-700 mb-1 flex items-center gap-2">
                  <span>🧭</span> Navigation Options
                </h3>
                <p className="text-xs text-gray-500 mb-4">Decide how students can move through the quiz.</p>
                <div className="space-y-4">
                  <label className="flex items-center gap-4 p-4 bg-white rounded-lg border-2 border-pink-200 hover:border-pink-300 transition-all duration-200 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={currentQuiz.allowSkip} 
                      onChange={e => setCurrentQuiz(c => ({ ...c, allowSkip: e.target.checked }))} 
                      className="text-pink-600 w-5 h-5"
                    />
                    <div>
                      <div className="font-medium text-pink-700">Allow students to skip questions</div>
                      <div className="text-sm text-gray-600">Students can skip questions and return later</div>
                    </div>
                  </label>
                  <label className="flex items-center gap-4 p-4 bg-white rounded-lg border-2 border-pink-200 hover:border-pink-300 transition-all duration-200 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={currentQuiz.allowGoBack} 
                      onChange={e => setCurrentQuiz(c => ({ ...c, allowGoBack: e.target.checked }))} 
                      className="text-pink-600 w-5 h-5"
                    />
                    <div>
                      <div className="font-medium text-pink-700">Allow students to go back to previous questions</div>
                      <div className="text-sm text-gray-600">Students can navigate back to previous questions</div>
                    </div>
                  </label>
                </div>
              </div>

              {/* Removed per request: Test Settings Save button (use green Save Quiz button in sidebar) */}
            </section>
          )}
        </main>
      </div>
      {/* Deploy modal removed per request */}
    </div>
  )
}

function QuizListSection({ savedQuizzes, onLoadQuiz, onDeleteQuiz, deployQuizFn, onDeactivateQuiz }) {
  const { classes } = useClassData()
  const allClassesNormalized = React.useMemo(() => {
    try { return Array.isArray(classes) ? classes : Object.values(classes || {}).flat() } catch { return [] }
  }, [classes])
  const [deployOverlayOpen, setDeployOverlayOpen] = React.useState(false)
  const [pendingDeployQuiz, setPendingDeployQuiz] = React.useState(null)
  const [deploying, setDeploying] = React.useState(false)
  const [selectedClassId, setSelectedClassId] = React.useState('')
  React.useEffect(() => {
    if (deployOverlayOpen) {
      const def = (pendingDeployQuiz?.deployedTo) || allClassesNormalized[0]?.id || ''
      setSelectedClassId(def)
    }
  }, [deployOverlayOpen, pendingDeployQuiz, allClassesNormalized])
  // ticker to re-render cards so buttons flip exactly when time ends
  const [nowTs, setNowTs] = React.useState(Date.now())
  const alreadyDeactivatedRef = React.useRef(new Set())
  React.useEffect(() => {
    const id = setInterval(() => setNowTs(Date.now()), 5000)
    return () => clearInterval(id)
  }, [])

  // Auto-deactivate immediately when time is up (no overlays)
  React.useEffect(() => {
    try {
      (savedQuizzes || []).forEach(quiz => {
        if (!quiz?.activated) return
        const deployedVal = quiz.deployedAt && typeof quiz.deployedAt.toDate === 'function' ? quiz.deployedAt.toDate() : (quiz.deployedAt ? new Date(quiz.deployedAt) : null)
        if (!deployedVal || isNaN(deployedVal.getTime())) return
        const hours = Number(quiz.activationHours || 24)
        const expiry = new Date(deployedVal.getTime() + hours * 60 * 60 * 1000)
        const isExpired = nowTs >= expiry.getTime()
        if (isExpired && !alreadyDeactivatedRef.current.has(quiz.id)) {
          alreadyDeactivatedRef.current.add(quiz.id)
          // call provided handler to persist deactivation (updates Firebase + state)
          onDeactivateQuiz?.(quiz)
        }
      })
    } catch {}
  }, [nowTs, savedQuizzes, onDeactivateQuiz])
  return (
    <>
    <section className="rounded-2xl p-8 shadow-lg border border-pink-200 bg-white/95 backdrop-blur-sm">
      <div className="flex items-center gap-3 mb-6">
        <span className="text-2xl">📚</span>
        <h2 className="text-2xl font-bold text-pink-700">Saved Quizzes</h2>
      </div>
      
      {savedQuizzes.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          <div className="text-6xl mb-4">📝</div>
          <div className="text-xl font-medium mb-2">No saved quizzes yet</div>
          <div className="text-sm">Create your first quiz to get started!</div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:gap-5 lg:gap-6">
          {savedQuizzes.map(quiz => {
            const deployedVal = quiz.deployedAt && typeof quiz.deployedAt.toDate === 'function' ? quiz.deployedAt.toDate() : (quiz.deployedAt ? new Date(quiz.deployedAt) : null)
            const hasValidDeployed = deployedVal && !isNaN(deployedVal.getTime())
            const hours = Number(quiz.activationHours || 24)
            const expiry = hasValidDeployed ? new Date(deployedVal.getTime() + hours * 60 * 60 * 1000) : null
            const isExpired = !!quiz.activated && expiry && nowTs >= expiry.getTime()
            const isActiveForUi = !!quiz.activated && !isExpired
            return (
            <div key={quiz.id} className="relative p-6 bg-white rounded-2xl border-2 border-pink-200 hover:border-pink-300 transition-all duration-200 shadow-md hover:shadow-xl flex flex-col min-h-[220px]">
              {isActiveForUi && (
                <span className="absolute top-4 right-4 px-2 py-1 bg-green-100 text-green-700 text-xs font-semibold rounded-full border border-green-200">
                  {(() => {
                    const all = allClassesNormalized
                    const cls = all.find(c => c.id === quiz.deployedTo)
                    const name = cls?.name || 'Active'
                    return `Active • ${name}`
                  })()}
                </span>
              )}
              <div className="mb-2">
                <h3 className="text-xl font-extrabold text-pink-700 mb-1 truncate">{quiz.name || 'Untitled Quiz'}</h3>
                {quiz.description && (
                  <p className="text-sm text-gray-600 line-clamp-3 leading-5">{quiz.description}</p>
                )}
              </div>
              <div className="mb-5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center min-w-0">
                <div className="rounded-xl bg-pink-50 border border-pink-100 px-3 py-2">
                  <div className="text-[10px] uppercase tracking-wide text-gray-500 break-words">Questions</div>
                  <div className="text-base font-bold text-pink-700">{quiz.questions?.length || 0}</div>
                </div>
                <div className="rounded-xl bg-pink-50 border border-pink-100 px-3 py-2">
                  <div className="text-[10px] uppercase tracking-wide text-gray-500 break-words">Max Attempts</div>
                  <div className="text-base font-bold text-pink-700">{quiz.maxAttempts || 1}</div>
                </div>
                <div className="rounded-xl bg-pink-50 border border-pink-100 px-3 py-2">
                  <div className="text-[10px] uppercase tracking-wide text-gray-500 break-words">Pass</div>
                  <div className="text-base font-bold text-pink-700">{quiz.passPercentage || 60}%</div>
                </div>
                <div className="rounded-xl bg-pink-50 border border-pink-100 px-3 py-2">
                  <div className="text-[10px] uppercase tracking-wide text-gray-500 break-words">Order</div>
                  <div className="text-base font-bold text-pink-700">{(quiz.questionOrder || 'fixed') === 'shuffled' ? 'Shuffled' : 'Fixed'}</div>
                </div>
              </div>
              <div className="mt-auto grid grid-cols-1 md:grid-cols-3 gap-2 items-stretch min-w-0">
                <div className="space-y-2 md:col-span-2">
                  <button
                    onClick={() => onLoadQuiz(quiz)}
                    className="w-full px-3 py-2 md:px-4 md:py-2 bg-pink-100 text-pink-700 rounded-lg hover:bg-pink-200 transition-colors text-sm font-semibold text-center break-words whitespace-normal overflow-hidden"
                  >
                    ✏️ Edit Quiz
                  </button>
                  <button
                    onClick={() => onDeleteQuiz(quiz.id)}
                    className="w-full px-3 py-2 md:px-4 md:py-2 bg-red-100 text-red-700 rounded-lg hover:bg-red-200 transition-colors text-sm font-semibold text-center break-words whitespace-normal overflow-hidden"
                  >
                    🗑️ Delete
                  </button>
                </div>
                <div className="flex flex-col gap-2">
                  <button
                  onClick={async () => {
                    if (isActiveForUi) { onDeactivateQuiz(quiz); return }
                    setPendingDeployQuiz(quiz)
                    setDeployOverlayOpen(true)
                  }}
                  className={`w-full px-4 py-3 md:px-5 md:py-4 rounded-lg transition-colors text-base font-semibold text-center break-words whitespace-normal overflow-hidden md:h-full ${
                    isActiveForUi 
                      ? 'bg-red-600 text-white hover:bg-red-700' 
                      : 'bg-pink-600 text-white hover:bg-pink-700'
                  }`}
                >
                  {isActiveForUi ? (
                    <div className="leading-snug">
                      <div>🔄 Deactivate Quiz</div>
                      <div className="text-xs opacity-90 mt-1">
                        {(() => {
                          try {
                            if (!hasValidDeployed) return ''
                            
                            const diffMs = expiry.getTime() - Date.now()
                            
                            if (diffMs <= 0) return 'Expired'
                            
                            const diffH = Math.floor(diffMs / 3600000)
                            const diffM = Math.floor((diffMs % 3600000) / 60000)
                            
                            if (isNaN(diffH) || isNaN(diffM)) return ''
                            
                            return `${diffH}h ${diffM}m remaining`
                          } catch (error) { 
                            console.error('Error calculating time remaining:', error)
                            return '' 
                          }
                        })()}
                      </div>
                    </div>
                  ) : (
                    '🚀 Deploy Quiz'
                  )}
                  </button>
                </div>
              </div>
            </div>
          )})}
        </div>
      )}
    </section>
    {deployOverlayOpen && (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
        <div className="w-full max-w-md rounded-2xl p-6 bg-white shadow-2xl border border-pink-100 relative">
          <button
            aria-label="Close"
            onClick={() => { if (!deploying) { setDeployOverlayOpen(false); setPendingDeployQuiz(null) } }}
            className="absolute top-3 right-3 text-gray-400 hover:text-gray-600"
          >
            ×
          </button>
          <h3 className="text-lg font-bold text-pink-700 mb-4">Select a class to deploy</h3>
          {allClassesNormalized.length === 0 ? (
            <div className="text-sm text-gray-600">No classes available. Create a class first.</div>
          ) : (
            <div className="space-y-4">
              <select
                value={selectedClassId}
                onChange={e => setSelectedClassId(e.target.value)}
                className="w-full px-3 py-2 bg-white border-2 border-pink-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-pink-100 focus:border-pink-400"
              >
                {allClassesNormalized.map(cls => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </select>
              <button
                disabled={deploying || !selectedClassId || !pendingDeployQuiz}
                onClick={async () => {
                  if (!pendingDeployQuiz || !selectedClassId) return
                  
                  // Check if there's already an active quiz in the selected class
                  // Use a simple approach by checking the savedQuizzes array
                  try {
                    const currentSavedQuizzes = savedQuizzes || []
                    const hasActiveQuizInClass = currentSavedQuizzes.some(quiz => 
                      quiz.deployedTo === selectedClassId && 
                      quiz.activated === true &&
                      quiz.status === 'deployed'
                    )
                    
                    if (hasActiveQuizInClass) {
                      alert('There is an active quiz already in this class. Please deactivate it first before deploying another quiz.')
                      return
                    }
                  } catch (error) {
                    console.log('Could not check for active quiz, proceeding with deployment:', error)
                  }
                  
                  try {
                    setDeploying(true)
                    const success = await deployQuizFn(pendingDeployQuiz, selectedClassId)
                    if (success) {
                      setDeployOverlayOpen(false)
                      setPendingDeployQuiz(null)
                    } else {
                      alert('Failed to deploy quiz. Please try again.')
                    }
                  } catch (e) {
                    console.error('Deploy handler error:', e)
                    alert('Unable to deploy quiz. Please try again.')
                  } finally {
                    setDeploying(false)
                  }
                }}
                className={`w-full px-4 py-2 rounded-lg text-sm font-semibold text-white ${deploying ? 'bg-pink-300' : 'bg-pink-600 hover:bg-pink-700'}`}
              >
                {deploying ? 'Deploying…' : 'Deploy'}
              </button>
            </div>
          )}
        </div>
      </div>
    )}
    </>
  )
}

function DeployModal({ onClose, onConfirm, quiz }) {
  const { classes } = useClassData()
  const all = Object.values(classes).flat()
  const [targetId, setTargetId] = useState(all[0]?.id || '')
  
  // Calculate time remaining if quiz is active
  const getTimeRemaining = () => {
    if (!quiz.activated || !quiz.deployedAt) return null
    
    try {
      // Handle Firestore timestamp
      let deployedAt
      if (quiz.deployedAt && typeof quiz.deployedAt.toDate === 'function') {
        deployedAt = quiz.deployedAt.toDate()
      } else if (quiz.deployedAt) {
        deployedAt = new Date(quiz.deployedAt)
      } else {
        return null
      }
      
      // Validate the deployedAt date
      if (!deployedAt || isNaN(deployedAt.getTime())) {
        console.error('Invalid deployedAt date in getTimeRemaining:', quiz.deployedAt)
        return null
      }
      
      const activationHours = Number(quiz.activationHours || 24)
      if (isNaN(activationHours) || activationHours <= 0) return null
      
      const expiryTime = new Date(deployedAt.getTime() + (activationHours * 60 * 60 * 1000))
      const now = new Date()
      
      if (now >= expiryTime) return 'expired'
      
      const remainingMs = expiryTime.getTime() - now.getTime()
      const remainingHours = Math.floor(remainingMs / (1000 * 60 * 60))
      const remainingMinutes = Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60))
      
      if (isNaN(remainingHours) || isNaN(remainingMinutes)) return null
      
      return `${remainingHours}h ${remainingMinutes}m`
    } catch {
      return null
    }
  }
  
  const timeRemaining = getTimeRemaining()
  
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose}></div>
      <div className="relative z-10 w-full max-w-md rounded-2xl p-6" style={{ background: 'rgba(255,255,255,0.95)' }}>
        {quiz.activated ? (
          // Quiz is deployed - show deactivation options
          <div>
            <h3 className="text-lg font-semibold text-pink-700 mb-3">Quiz Status</h3>
            <div className="mb-4 p-3 bg-green-50 rounded-lg border border-green-200">
              <div className="text-sm text-green-700 font-medium">Quiz is currently active</div>
              <div className="text-xs text-green-600 mt-1">
                Deployed to: {all.find(c => c.id === quiz.deployedTo)?.name || 'Unknown Class'}
              </div>
              {timeRemaining === 'expired' && (
                <div className="text-xs text-red-600 mt-1">
                  Quiz has expired and will be automatically deactivated
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={onClose} className="px-4 py-2 rounded-md bg-white/70 text-pink-700 border">Close</button>
              <button onClick={() => onConfirm('deactivate')} className="px-4 py-2 rounded-md bg-red-600 text-white">Deactivate Now</button>
            </div>
          </div>
        ) : (
          // Quiz is not deployed - show class selection
          <div>
            <h3 className="text-lg font-semibold text-pink-700 mb-3">Deploy Quiz</h3>
            <p className="text-sm text-gray-600 mb-4">Select a class to deploy this quiz to:</p>
            <select 
              value={targetId} 
              onChange={e => setTargetId(e.target.value)} 
              className="w-full rounded-md p-3 bg-white/90 border border-pink-100 focus:outline-none focus:ring-2 focus:ring-pink-300"
            >
              {all.map(c => (
                <option key={c.id} value={c.id}>{c.name} ({c.strand})</option>
              ))}
            </select>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={onClose} className="px-4 py-2 rounded-md bg-white/70 text-pink-700 border">Cancel</button>
              <button onClick={() => onConfirm(targetId)} className="px-4 py-2 rounded-md bg-pink-600 text-white">Deploy Quiz</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}


