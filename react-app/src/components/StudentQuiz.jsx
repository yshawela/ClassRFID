// Utility: Format string to Title Case, trim, and normalize spaces
function formatTitleCase(str) {
  if (!str) return '';
  return str
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, c => c.toUpperCase());
}

// Utility: Shuffle array using Fisher-Yates algorithm
function shuffleArray(array) {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}
import React, { useState, useEffect, useRef } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { useQuiz } from '../contexts/QuizContext'
import { checkEssayAnswer, validateEssayAnswer, getWordCount } from '../services/aiService'

export default function StudentQuiz({ quiz, onBack }) {
  const { user } = useAuth()
  const { recordAttempt, canStudentTakeQuiz, getStudentAttempts, startQuizAttempt } = useQuiz()
  
  // Debug: Log quiz data received by StudentQuiz
  useEffect(() => {
    if (quiz && quiz.questions) {
      console.log('StudentQuiz: Received quiz data:', {
        name: quiz.name,
        questionOrder: quiz.questionOrder,
        allowSkip: quiz.allowSkip,
        allowGoBack: quiz.allowGoBack,
        questions: quiz.questions.map(q => ({
          id: q.id,
          type: q.type,
          correctIndex: q.correctIndex,
          correctIndexes: q.correctIndexes,
          hasCorrectIndex: q.correctIndex !== undefined,
          hasCorrectIndexes: Array.isArray(q.correctIndexes),
          options: q.options
        }))
      })
    }
  }, [quiz])

  // If viewing past results, render attempts list and allow drilling into details
  const viewingPast = !!quiz?.showPastResults
  const [selectedAttemptId, setSelectedAttemptId] = useState(null)
  const [attemptsForQuiz, setAttemptsForQuiz] = useState([])
  useEffect(() => {
    try {
      if (viewingPast && quiz?.id && user?.email && typeof getStudentAttempts === 'function') {
        const atts = getStudentAttempts(user.email, quiz.id) || []
        // newest first
        const sorted = atts.slice().sort((a,b)=> new Date(b.timestamp)-new Date(a.timestamp))
        setAttemptsForQuiz(sorted)
        // Always show attempt list first; student chooses which to view
        setSelectedAttemptId(null)
      }
    } catch {}
  }, [viewingPast, quiz?.id, user?.email])

  if (viewingPast) {
    const selectedAttempt = attemptsForQuiz.find(a => a.id === selectedAttemptId) || null
    const detail = selectedAttempt?.detail || {}
    const qList = quiz?.questions || []
    // Step 1: attempts list only OVERLAY in center
    if (!selectedAttempt) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
          <div className="absolute inset-0 bg-black/20" onClick={onBack}></div>
          <div className="relative z-10 w-full max-w-[min(100vw-1rem,44rem)] sm:max-w-3xl bg-white/95 border border-pink-100 rounded-2xl shadow-xl overflow-hidden max-h-[85vh] flex flex-col">
            <div className="px-3 sm:px-4 pt-3">
              <button onClick={onBack} className="text-sm sm:text-base text-pink-600 hover:text-pink-700 font-semibold">← Back</button>
            </div>
            <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-pink-100">
              <div className="text-lg sm:text-xl font-extrabold text-pink-700">Your Attempts</div>
              <div className="text-xs sm:text-sm text-gray-500 mt-0.5">Tap an attempt to view your answers and the correct answers</div>
            </div>
            <div className="divide-y overflow-y-auto overflow-x-hidden">
              {attemptsForQuiz.map((att, idx) => {
                const indexLabel = `Attempt #${attemptsForQuiz.length - idx}`
                const percent = Math.round(att.score || 0)
                const earned = att.detail?.earnedPoints
                const totalPts = att.detail?.totalPoints || (quiz?.questions||[]).reduce((s,q)=>s+(Number(q.points)||1),0)
                const pointsStr = typeof earned==='number' ? `(${(Math.round(earned*10)/10)}/${totalPts} pts)` : `(${totalPts} pts)`
                const passed = !!att.passed
                
                // Dynamic color for percentage based on passing score
                const passingScore = quiz?.passingScore || 70
                let percentColor = 'text-pink-700' // default
                if (percent >= passingScore) {
                  percentColor = 'text-green-900' // passing 
                } else if (percent >= 40) {
                  percentColor = 'text-yellow-700' // borderline 
                } else {
                  percentColor = 'text-red-700' // poor 
                }
                
                return (
                  <button
                    key={att.id}
                    className="w-full px-4 sm:px-6 py-3 sm:py-4 text-left hover:bg-pink-50 transition-colors"
                    onClick={()=>setSelectedAttemptId(att.id)}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 min-w-0">
                        <div className="text-pink-700 font-extrabold text-base sm:text-lg whitespace-nowrap">{indexLabel}</div>
                        <div className={`text-3xl sm:text-4xl leading-none font-black tracking-tight whitespace-nowrap ${percentColor}`}>{percent}%</div>
                        <div className="text-xs sm:text-sm text-gray-600 font-semibold bg-gray-50 border border-gray-200 rounded-full px-2.5 py-1 whitespace-nowrap">{pointsStr}</div>
                        <div className={`text-xs sm:text-sm font-bold rounded-full px-2.5 py-1 border whitespace-nowrap ${passed?'text-green-700 bg-green-50 border-green-200':'text-red-700 bg-red-50 border-red-200'}`}>{passed?'✅ Passed':'❌ Failed'}</div>
                      </div>
                      <div className="text-xs sm:text-sm text-gray-500 sm:text-right break-words">{new Date(att.timestamp).toLocaleString(undefined,{hour12:true})}</div>
                    </div>
                  </button>
                )
              })}
              {!attemptsForQuiz.length && (
                <div className="px-4 sm:px-6 py-4 text-sm text-gray-500">No attempts yet.</div>
              )}
            </div>
          </div>
        </div>
      )
    }
    // Step 2: answers detail for a selected attempt (overlay center)
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
        <div className="absolute inset-0 bg-black/20" onClick={() => setSelectedAttemptId(null)}></div>
        <div className="relative z-10 w-full max-w-[min(100vw-1rem,52rem)] sm:max-w-4xl bg-white/95 border border-pink-100 rounded-2xl shadow-xl overflow-hidden max-h-[85vh] flex flex-col">
          <div className="flex items-center justify-between px-3 sm:px-4 pt-3">
            <button onClick={() => setSelectedAttemptId(null)} className="text-sm sm:text-base text-pink-600 hover:text-pink-700 font-semibold">← Back to Attempts</button>
            <h3 className="text-lg sm:text-xl font-bold text-pink-700 text-center truncate max-w-[60%] sm:max-w-none">{quiz?.name}</h3>
            <div className="hidden sm:block w-10" />
          </div>
          <div className="px-4 sm:px-6 pb-2 sm:pb-3 text-xs sm:text-sm text-gray-500">{new Date(selectedAttempt.timestamp).toLocaleString(undefined,{hour12:true})} — Score: {Math.round(selectedAttempt.score||0)}%</div>
          <div className="px-3 sm:px-4 pb-4 overflow-y-auto overflow-x-hidden space-y-3">
            {qList.map((q, idx) => {
              const qa = (detail.questionAnswers||[]).find(x=>x.questionId===q.id)
              const isMc = q.type==='mc'
              const userIndex = qa?.userAnswerIndex
              const correctIdx = qa?.correctIndex
              const correctIndexes = qa?.correctIndexes
              const isCorrect = qa?.isCorrect
              return (
                <div key={q.id} className="p-3 sm:p-4 rounded-lg border border-pink-100 bg-white">
                  <div className="font-medium mb-2 text-pink-700 text-sm sm:text-base">Q{idx+1}. {q.question||q.text}</div>
                  {isMc ? (
                    <div className="text-xs sm:text-sm space-y-1">
                      {q.options?.map((opt,i)=>{
                        const chosen = i===userIndex
                        const correct = Array.isArray(correctIndexes) ? correctIndexes.includes(i) : i===correctIdx
                        const cls = correct
                          ? 'text-green-700 font-semibold'
                          : chosen && !correct
                            ? 'text-red-600 font-semibold'
                            : 'text-gray-800'
                        return (
                          <div key={i} className={`px-2 py-1 break-words ${cls}`}>
                            {String.fromCharCode(65+i)}. {opt}
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <div className="text-xs sm:text-sm">
                      <div className="mb-1 break-words"><span className="font-semibold">Your Answer:</span> <span className="font-semibold text-gray-900">{qa?.studentAnswer||'—'}</span></div>
                      <div className="mb-1 break-words"><span className="font-semibold text-green-700">Reference:</span> <span className="text-green-700 font-semibold">{qa?.teacherAnswer||q.answerKey||''}</span></div>
                      {detail.essayResults && (
                        <div className="text-[11px] sm:text-xs text-gray-500">Similarity: {(detail.essayResults.find(e=>e.questionId===q.id)?.similarity)||0}%</div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    )
  }

  // Shuffle questions and answers if needed
  const [shuffledQuestions, setShuffledQuestions] = useState([])
  const [shuffledAnswers, setShuffledAnswers] = useState({})
  
  useEffect(() => {
    if (quiz && quiz.questions) {
      let questionsToUse = [...quiz.questions]
      
      // Shuffle questions if questionOrder is 'shuffled'
      if (quiz.questionOrder === 'shuffled') {
        console.log('StudentQuiz: Shuffling questions')
        questionsToUse = shuffleArray([...quiz.questions])
      }
      
      // Keep answers in original order as created by teacher
      const questionsWithOriginalAnswers = questionsToUse.map(q => {
        // Return questions as-is without shuffling answers
        return q
      })
      
      setShuffledQuestions(questionsWithOriginalAnswers)
    }
  }, [quiz])

  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0)
  const [answers, setAnswers] = useState({})
  const [timeRemaining, setTimeRemaining] = useState(null)
  const [quizStarted, setQuizStarted] = useState(false)
  const [quizCompleted, setQuizCompleted] = useState(false)
  const [score, setScore] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const timerRef = useRef(null)

  const currentQuestion = shuffledQuestions[currentQuestionIndex] || quiz.questions[currentQuestionIndex]
  const totalQuestions = shuffledQuestions.length || quiz.questions.length

  // Check if student can take this quiz
  const canTakeQuiz = user?.email ? canStudentTakeQuiz(user.email, quiz) : false
  
  // Get student's previous attempts
  const studentAttempts = user?.email ? getStudentAttempts(user.email, quiz.id) : []

  // Check if there's a "started" attempt that should be continued
  const startedAttempt = studentAttempts.find(attempt => attempt.status === 'started')
  
  // Auto-start quiz if there's a started attempt
  useEffect(() => {
    if (startedAttempt && !quizStarted && !quizCompleted) {
      console.log('Found started attempt, auto-starting quiz:', startedAttempt)
    setQuizStarted(true)
    }
  }, [startedAttempt, quizStarted, quizCompleted])

  const startQuiz = async () => {
    if (!user?.email || !quiz?.id) {
      console.error('Missing user email or quiz ID for starting quiz')
      return
    }
    
    // Start the quiz attempt (this will decrement remaining attempts)
    const success = await startQuizAttempt(user.email, quiz.id)
    if (success) {
    setQuizStarted(true)
    } else {
      console.error('Failed to start quiz attempt - no attempts remaining')
      // Could show an error message to the user here
    }
  }

  const handleAnswerChange = (questionId, answer) => {
    setAnswers(prev => ({
      ...prev,
      [questionId]: answer
    }))
  }

  const nextQuestion = () => {
    if (submitting || quizCompleted) {
      console.log('Quiz already submitted, skipping nextQuestion...')
      return
    }
    
    // Check if skip is disabled and current question has no answer
    if (!quiz.allowSkip && currentQuestion) {
      const currentAnswer = answers[currentQuestion.id]
      const hasAnswer = currentAnswer !== undefined && currentAnswer !== null && currentAnswer !== ''
      
      if (!hasAnswer) {
        console.log('StudentQuiz: Cannot proceed - skip disabled and no answer provided')
        return
      }
    }
    
    if (currentQuestionIndex < totalQuestions - 1) {
      setCurrentQuestionIndex(prev => prev + 1)
    } else {
      console.log('Last question reached, submitting quiz...')
      submitQuiz()
    }
  }

  const previousQuestion = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex(prev => prev - 1)
    }
  }

  const submitQuiz = async () => {
    if (submitting || quizCompleted) {
      console.log('Quiz already submitted or submitting, skipping...')
      return
    }
    console.log('Starting quiz submission...')
    setSubmitting(true)
    // Stop any active timers immediately
    try { if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null } } catch {}
    // Calculate score
    let correctAnswers = 0
    let totalPoints = 0
    let earnedPoints = 0
    const essayResults = []

    // Process all questions (use shuffled questions if available)
    const questionsToProcess = shuffledQuestions.length > 0 ? shuffledQuestions : quiz.questions
    const questionAnswers = []
    for (const question of questionsToProcess) {
      totalPoints += question.points || 1
      const userAnswer = answers[question.id]
      
      if (question.type === 'mc') {
        // Debug: Log question data for debugging
        console.log('StudentQuiz: Processing MC question:', {
          questionId: question.id,
          userAnswer: userAnswer,
          correctIndex: question.correctIndex,
          correctIndexes: question.correctIndexes,
          hasCorrectIndex: question.correctIndex !== undefined,
          hasCorrectIndexes: Array.isArray(question.correctIndexes)
        })
        
        // Handle both single correct answer and multiple correct answers
        let isCorrect = false
        if (Array.isArray(question.correctIndexes) && question.correctIndexes.length > 0) {
          // Multiple correct answers
          isCorrect = question.correctIndexes.includes(userAnswer)
          console.log('StudentQuiz: Multiple correct answers check:', { userAnswer, correctIndexes: question.correctIndexes, isCorrect })
        } else {
          // Single correct answer
          isCorrect = userAnswer === question.correctIndex
          console.log('StudentQuiz: Single correct answer check:', { userAnswer, correctIndex: question.correctIndex, isCorrect })
        }
        
        if (isCorrect) {
          correctAnswers++
          earnedPoints += question.points || 1
        }
        
        questionAnswers.push({
          questionId: question.id || '',
          type: 'mc',
          questionText: question.text || question.question || '',
          userAnswerIndex: userAnswer !== undefined ? userAnswer : null,
          correctIndex: question.correctIndex !== undefined ? question.correctIndex : null,
          correctIndexes: question.correctIndexes !== undefined ? question.correctIndexes : null,
          isCorrect: Boolean(isCorrect),
          points: question.points || 1
        })
      } else if (question.type === 'essay') {
        // Use AI to check essay answers and award points proportionally
        if (userAnswer && question.answerKey) {
          try {
            console.log('StudentQuiz: Checking essay answer with AI:', {
              questionId: question.id,
              studentAnswer: userAnswer,
              teacherAnswer: question.answerKey,
              maxPoints: question.points
            })
            
            const aiResult = await checkEssayAnswer(userAnswer, question.answerKey)
            console.log('StudentQuiz: AI result:', aiResult)
            
            const maxPts = Number(question.points) || 1
            const similarity = Number(aiResult.similarity) || 0
            
            // New essay scoring logic based on points and similarity
            let awarded = 0
            if (maxPts <= 3) {
              // For questions ≤3 points: 70%+ similarity = perfect score, <70% = zero
              awarded = similarity >= 70 ? maxPts : 0
            } else {
              // For questions >3 points: proportional scoring based on similarity
              awarded = (similarity / 100) * maxPts
            }
            
            earnedPoints += awarded
            
            essayResults.push({
              questionId: question.id,
              questionText: question.text,
              studentAnswer: userAnswer,
              teacherAnswer: question.answerKey,
              similarity: similarity,
              feedback: aiResult.feedback || '',
              passed: Boolean(aiResult.passed),
              keyConcepts: aiResult.keyConcepts || [],
              strengths: aiResult.strengths || [],
              improvements: aiResult.improvements || [],
              maxPoints: maxPts,
              awardedPoints: Math.round(awarded * 100) / 100 // Round to 2 decimal places
            })
            
            console.log('StudentQuiz: Essay scoring:', {
              maxPoints: maxPts,
              similarity: similarity,
              awardedPoints: awarded,
              totalEarnedPoints: earnedPoints
            })
            
            // Count as correct if similarity is above threshold (for statistics)
            if (similarity >= 60) {
                correctAnswers++
            }
          } catch (error) {
            console.error('AI Essay Check Error:', error)
            // Fallback: give partial points for essay attempts
            const maxPts = Number(question.points) || 1
            const fallbackPoints = maxPts * 0.5
            earnedPoints += fallbackPoints
            if (maxPts <= 1) correctAnswers += 0.5
            essayResults.push({
              questionId: question.id,
              questionText: question.text,
              studentAnswer: userAnswer,
              teacherAnswer: question.answerKey,
              similarity: 50,
              feedback: 'AI checking unavailable. Manual review required.',
              passed: false,
              maxPoints: maxPts,
              awardedPoints: Math.round(fallbackPoints * 100) / 100
            })
          }
        } else if (userAnswer && !question.answerKey) {
          // Student provided answer but no teacher reference answer - mark for manual evaluation
          const maxPts = Number(question.points) || 1
          essayResults.push({
            questionId: question.id,
            questionText: question.text,
            studentAnswer: userAnswer,
            teacherAnswer: '',
            similarity: 0,
            feedback: 'No reference answer provided by teacher. This will be evaluated manually.',
            passed: false,
            maxPoints: maxPts,
            awardedPoints: 0,
            needsManualEvaluation: true
          })
        } else {
          // No answer provided
          const maxPts = Number(question.points) || 1
          essayResults.push({
            questionId: question.id,
            questionText: question.text,
            studentAnswer: userAnswer || '',
            teacherAnswer: question.answerKey || '',
            similarity: 0,
            feedback: 'No answer provided.',
            passed: false,
            maxPoints: maxPts,
            awardedPoints: 0
          })
        }
        questionAnswers.push({
          questionId: question.id,
          type: 'essay',
          questionText: question.text,
          studentAnswer: userAnswer || '',
          teacherAnswer: question.answerKey || '',
          // Score for essay derived from AI result later; mark placeholder
          autoEvaluated: !!(userAnswer && question.answerKey),
          needsManualEvaluation: !!(userAnswer && !question.answerKey)
        })
      }
    }

    // Percentage is based on points earned vs total points to support proportional essay scoring
    const percentage = totalPoints > 0 && !isNaN(earnedPoints) && !isNaN(totalPoints) ? Math.round((earnedPoints / totalPoints) * 100) : 0
    const passed = percentage >= (quiz.passPercentage || 70)
    
    const scoreData = {
      correctAnswers: Number(correctAnswers) || 0,
      totalQuestions: Number(totalQuestions) || 0,
      percentage: Number(percentage) || 0,
      passed: Boolean(passed),
      earnedPoints: Number(earnedPoints) || 0,
      totalPoints: Number(totalPoints) || 0,
      essayResults
    }
    
    console.log('Score calculation:', {
      earnedPoints,
      totalPoints,
      percentage,
      passed,
      correctAnswers,
      totalQuestions
    })
    
    // Record the attempt
    if (user?.email) {
      const detail = {
        version: 1,
        questionAnswers: questionAnswers || [],
        essayResults: essayResults || [],
        rawAnswers: answers || {},
        earnedPoints: earnedPoints || 0,
        totalPoints: totalPoints || 0
      }
      
      // Debug: Log the detail object to check for undefined values
      console.log('StudentQuiz: Detail object being sent:', detail)
      console.log('StudentQuiz: Checking for undefined values:', {
        version: detail.version,
        questionAnswers: detail.questionAnswers,
        essayResults: detail.essayResults,
        rawAnswers: detail.rawAnswers,
        earnedPoints: detail.earnedPoints,
        totalPoints: detail.totalPoints
      })
      
      try {
        await recordAttempt(user.email, quiz.id, percentage, passed, detail)
        console.log('Quiz attempt recorded successfully')
      } catch (error) {
        console.error('Failed to record quiz attempt:', error)
      }
    }
    
    setScore(scoreData)
    setQuizCompleted(true)
    setSubmitting(false)
  }

  // Timer logic
  useEffect(() => {
    if (!quizStarted || quizCompleted) return

    // Handle different time modes
    if (quiz.timeMode === 'unlimited') {
      setTimeRemaining(null)
      return
    }

    if (quiz.timeMode === 'total' && quiz.totalTimeMinutes) {
      const startTime = Date.now()
      const totalTimeMs = quiz.totalTimeMinutes * 60 * 1000
      if (timerRef.current) { try { clearInterval(timerRef.current) } catch {} }
      timerRef.current = setInterval(() => {
        const elapsed = Date.now() - startTime
        const remaining = Math.max(0, totalTimeMs - elapsed)
        
        if (remaining === 0) {
          setQuizCompleted(true)
          try { if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null } } catch {}
        } else {
          const minutes = Math.floor(remaining / 60000)
          const seconds = Math.floor((remaining % 60000) / 1000)
          setTimeRemaining(`${minutes}:${seconds.toString().padStart(2, '0')}`)
        }
      }, 1000)

      return () => { try { if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null } } catch {} }
    }

    if (quiz.timeMode === 'perQuestion' && quiz.perQuestionSeconds) {
      const startTime = Date.now()
      const questionTimeMs = quiz.perQuestionSeconds * 1000
      if (timerRef.current) { try { clearInterval(timerRef.current) } catch {} }
      timerRef.current = setInterval(() => {
        const elapsed = Date.now() - startTime
        const remaining = Math.max(0, questionTimeMs - elapsed)
        
        if (remaining === 0) {
          // Auto-advance to next question or submit if last question
          if (submitting || quizCompleted) {
            console.log('Quiz already submitted, stopping timer...')
            try { if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null } } catch {}
            return
          }
          if (currentQuestionIndex < totalQuestions - 1) {
            nextQuestion()
          } else {
            console.log('Timer expired on last question, submitting quiz...')
            submitQuiz()
          }
          try { if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null } } catch {}
        } else {
          const seconds = Math.floor(remaining / 1000)
          setTimeRemaining(`${seconds}s`)
        }
      }, 1000)

      return () => { try { if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null } } catch {} }
    }
  }, [quizStarted, quizCompleted, quiz.timeMode, quiz.totalTimeMinutes, quiz.perQuestionSeconds, currentQuestionIndex, totalQuestions])

  // Show results if student can't take quiz but has completed attempts (not just started ones)
  const completedAttempts = studentAttempts.filter(attempt => attempt.status !== 'started')
  if (!canTakeQuiz && completedAttempts.length > 0) {
    const latestAttempt = [...studentAttempts].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))[0]
    return (
      <div className="min-h-screen bg-pink-50 flex items-center justify-center p-2 sm:p-4">
        <div className="bg-white rounded-2xl p-4 sm:p-6 lg:p-8 max-w-4xl w-full shadow-lg overflow-hidden">
          <div className="text-center mb-6">
            <div className="text-6xl mb-4">📊</div>
            <h1 className="text-3xl font-bold text-pink-700 mb-2">{quiz.name}</h1>
            <p className="text-gray-600">Your Quiz Results</p>
          </div>
          
          <div className="space-y-4">
            <div className="bg-pink-50 rounded-lg p-4">
              <h3 className="text-lg font-semibold text-pink-700 mb-2">Quiz Information</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                <div>
                  <span className="font-medium">Questions:</span> {quiz.questions?.length || 0}
                </div>
                <div>
                  <span className="font-medium">Max Attempts:</span> {quiz.maxAttempts || 1}
                </div>
                <div>
                  <span className="font-medium">Pass Percentage:</span> {quiz.passPercentage || 70}%
                </div>
              </div>
            </div>
            
            <div className="bg-gray-50 rounded-lg p-4">
              <h3 className="text-lg font-semibold text-gray-700 mb-4">Your Attempts</h3>
              <div className="space-y-3">
                {studentAttempts
                  .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
                  .map((attempt, index) => (
                    <div key={attempt.id} className="p-3 bg-white rounded-lg border w-full">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between w-full">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                          <div className="text-base sm:text-lg font-bold text-pink-600 whitespace-nowrap">
                            Attempt #{studentAttempts.length - index}
                          </div>
                          <div className="flex items-baseline gap-2 text-xl sm:text-2xl font-extrabold text-pink-600">
                            <span className="leading-tight">{attempt.score}%</span>
                            {attempt.detail?.earnedPoints !== undefined && attempt.detail?.totalPoints !== undefined && (
                              <span className="text-xs sm:text-sm text-gray-500 whitespace-nowrap">
                                ({Math.round(attempt.detail.earnedPoints * 100) / 100}/{attempt.detail.totalPoints} pts)
                              </span>
                            )}
                          </div>
                          <div className={`inline-flex items-center gap-1 text-sm sm:text-base font-semibold ${attempt.passed ? 'text-green-600' : 'text-red-600'}`}>
                            <span aria-hidden="true">{attempt.passed ? '✅' : '❌'}</span>
                            <span className="leading-tight">{attempt.passed ? 'Passed' : 'Failed'}</span>
                          </div>
                        </div>
                        <div className="text-xs sm:text-sm text-gray-500 sm:text-right break-words">
                          {new Date(attempt.timestamp).toLocaleString(undefined, { hour12: true })}
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            {/* Latest attempt AI Essay Feedback */}
            {latestAttempt?.detail?.essayResults && latestAttempt.detail.essayResults.length > 0 && (
              <div className="bg-white rounded-lg p-4 border">
                <h3 className="text-lg font-semibold text-gray-800 mb-4">📝 Essay Feedback (Latest Attempt)</h3>
                <div className="space-y-4">
                  {latestAttempt.detail.essayResults.map((result, index) => (
                    <div key={index} className="bg-gray-50 rounded-lg p-3 sm:p-4 text-left">
                      <div className="mb-2">
                        <h4 className="font-medium text-gray-800">Question {index + 1}</h4>
                        <p className="text-sm text-gray-600 mb-2">{result.questionText}</p>
                      </div>
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4 mb-3">
                        <div>
                          <div className="text-sm font-medium text-gray-700 mb-1">Your Answer:</div>
                          <div className="text-sm text-gray-600 bg-white p-2 rounded border">{result.studentAnswer || 'No answer provided'}</div>
                        </div>
                        <div>
                          <div className="text-sm font-medium text-gray-700 mb-1">Reference Answer:</div>
                          <div className="text-sm text-gray-600 bg-white p-2 rounded border">{result.teacherAnswer}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-1 rounded text-xs font-medium ${result.passed ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{result.similarity}% Similarity</span>
                        <span className={`px-2 py-1 rounded text-xs font-medium ${result.passed ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{result.passed ? '✅ Passed' : '❌ Needs Improvement'}</span>
                      </div>
                      {/* Structured AI Feedback */}
                      {result.feedback && (
                        <div className="mt-3 space-y-2">
                          <div className="text-sm text-gray-600">
                            <strong>Feedback:</strong> {result.feedback}
                          </div>
                          {result.strengths && (
                            <div className="text-sm text-gray-600">
                              <strong>Strengths:</strong> {result.strengths}
                            </div>
                          )}
                          {result.improvements && (
                            <div className="text-sm text-gray-600">
                              <strong>Improvements:</strong> {result.improvements}
                            </div>
                          )}
                          {result.aiScore && (
                            <div className="text-sm text-gray-600">
                              <strong>AI Score:</strong> {result.aiScore}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
            
            <div className="text-center">
              <button
                onClick={onBack}
                className="px-4 sm:px-6 py-2 sm:py-3 bg-pink-600 text-white rounded-lg hover:bg-pink-700 transition-colors font-medium text-sm sm:text-base"
              >
                Back to Dashboard
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Show error if student can't take quiz and has no attempts
  if (!canTakeQuiz && studentAttempts.length === 0) {
    return (
      <div className="min-h-screen bg-pink-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl p-8 max-w-2xl w-full shadow-lg">
          <div className="text-center">
            <div className="text-6xl mb-4">🚫</div>
            <h1 className="text-3xl font-bold text-red-700 mb-4">No Attempts Remaining</h1>
            <p className="text-gray-600 mb-6">
              You have used all {quiz.maxAttempts || 1} attempt{(quiz.maxAttempts || 1) !== 1 ? 's' : ''} for this quiz.
            </p>
            <button
              onClick={onBack}
              className="px-6 py-3 bg-pink-600 text-white rounded-lg hover:bg-pink-700 transition-colors font-medium"
            >
              Back to Dashboard
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (!quizStarted) {
    return (
      <div className="min-h-screen bg-pink-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl p-8 max-w-2xl w-full shadow-lg">
          <div className="text-center">
            <div className="text-6xl mb-4">📝</div>
            <h1 className="text-3xl font-bold text-pink-700 mb-4">{quiz.name}</h1>
            {quiz.description && (
              <p className="text-gray-600 mb-6">{quiz.description}</p>
            )}
            
            <div className="bg-pink-50 rounded-lg p-6 mb-6 text-left">
              <h3 className="font-semibold text-pink-700 mb-3">Quiz Instructions</h3>
              {quiz.instructions && (
                <p className="text-gray-700 mb-4">{quiz.instructions}</p>
              )}
              <div className="space-y-2 text-sm text-gray-600">
                <div>• Total Questions: {totalQuestions}</div>
                <div>• Time Limit: {
                  quiz.timeMode === 'unlimited' ? 'Unlimited' :
                  quiz.timeMode === 'total' ? `${quiz.totalTimeMinutes} minutes total` :
                  quiz.timeMode === 'perQuestion' ? `${quiz.perQuestionSeconds} seconds per question` :
                  'Unlimited'
                }</div>
                <div>• Maximum Attempts: {quiz.maxAttempts || 1}</div>
                <div>• Passing Score: {quiz.passPercentage || 70}%</div>
                <div>• Question Types: {quiz.questions.some(q => q.type === 'mc') ? 'Multiple Choice' : ''} {quiz.questions.some(q => q.type === 'essay') ? 'Essay' : ''}</div>
              </div>
            </div>

            <div className="flex gap-4 justify-center">
              <button
                onClick={onBack}
                className="px-6 py-3 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors"
              >
                Back to Dashboard
              </button>
              <button
                onClick={startQuiz}
                className="px-6 py-3 bg-pink-600 text-white rounded-lg hover:bg-pink-700 transition-colors font-medium"
              >
                Start Quiz
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (quizCompleted) {
    console.log('Quiz completed, score:', score)
    return (
      <div className="min-h-screen bg-pink-50 flex items-center justify-center p-2 sm:p-4">
        <div className="bg-white rounded-2xl p-4 sm:p-6 lg:p-8 max-w-4xl w-full shadow-lg overflow-hidden">
          <div className="text-center">
            <div className={`text-6xl mb-4 ${score?.passed ? 'text-green-500' : 'text-red-500'}`}>
              {score?.passed ? '🎉' : '📝'}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-pink-700 mb-4">Quiz Completed!</h1>
            
            {score ? (
              <div className="bg-pink-50 rounded-lg p-4 sm:p-6 mb-6">
                <div className="text-xl sm:text-2xl font-bold text-pink-700 mb-2">
                  {score.percentage}% ({Math.round(score.earnedPoints * 100) / 100}/{score.totalPoints} pts)
                </div>
                <div className="text-lg mb-4">
                  {score.passed ? quiz.passMessage || 'Congratulations! You passed!' : quiz.failMessage || 'You did not pass this time.'}
                </div>
                <div className="text-sm text-gray-600">
                  Points Earned: {score.earnedPoints}/{score.totalPoints}
                </div>
              </div>
            ) : (
              <div className="bg-pink-50 rounded-lg p-6 mb-6">
                <div className="text-2xl font-bold text-pink-700 mb-2">
                  Loading score...
                </div>
              </div>
            )}

            {/* AI Essay Feedback */}
            {score.essayResults && score.essayResults.length > 0 && (
              <div className="mb-6">
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 sm:p-4 mb-4">
                  <h3 className="text-lg font-semibold text-blue-800 mb-2">🤖 AI-Powered Essay Scoring</h3>
                  <p className="text-sm text-blue-700">
                    Your essay answers are evaluated by AI based on conceptual understanding, not just word matching. 
                    Points are awarded proportionally based on how well you demonstrate understanding of the key concepts.
                  </p>
                  <div className="mt-2 text-xs text-blue-600">
                    <strong>Scoring:</strong> 90-100% = Excellent understanding, 70-89% = Good understanding, 50-69% = Partial understanding, Below 50% = Needs improvement
                  </div>
                </div>
                <h3 className="text-lg font-semibold text-gray-800 mb-4">📝 Essay Question Feedback</h3>
                <div className="space-y-4">
                  {score.essayResults.map((result, index) => (
                    <div key={index} className="bg-gray-50 rounded-lg p-3 sm:p-4 text-left">
                      <div className="mb-2">
                        <h4 className="font-medium text-gray-800">Question {index + 1}</h4>
                        <p className="text-sm text-gray-600 mb-2">{result.questionText}</p>
                      </div>
                      
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4 mb-3">
                        <div>
                          <div className="text-sm font-medium text-gray-700 mb-1">Your Answer:</div>
                          <div className="text-sm text-gray-600 bg-white p-2 rounded border">
                            {result.studentAnswer || 'No answer provided'}
                          </div>
                        </div>
                        <div>
                          <div className="text-sm font-medium text-gray-700 mb-1">Reference Answer:</div>
                          <div className="text-sm text-gray-600 bg-white p-2 rounded border">
                            {result.teacherAnswer || (result.needsManualEvaluation ? 'No reference answer provided - will be evaluated manually' : 'No reference answer')}
                          </div>
                        </div>
                      </div>
                      
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          {result.needsManualEvaluation ? (
                            <span className="px-2 py-1 rounded text-xs font-medium bg-orange-100 text-orange-700">
                              ⏳ Manual Evaluation Required
                            </span>
                          ) : (
                            <>
                          <span className={`px-2 py-1 rounded text-xs font-medium ${
                                result.similarity >= 80 ? 'bg-green-100 text-green-700' :
                                result.similarity >= 60 ? 'bg-yellow-100 text-yellow-700' :
                                'bg-red-100 text-red-700'
                          }`}>
                                {result.similarity}% AI Score
                          </span>
                          <span className={`px-2 py-1 rounded text-xs font-medium ${
                            result.passed ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                          }`}>
                            {result.passed ? '✅ Passed' : '❌ Needs Improvement'}
                          </span>
                            </>
                          )}
                        </div>
                        <div className="text-sm font-medium text-gray-700">
                          Points: {result.awardedPoints || 0}/{result.maxPoints || 1}
                        </div>
                      </div>
                      
                      {/* Structured AI Feedback */}
                      <div className="mt-3 space-y-2">
                        <div className="text-sm text-gray-600">
                          <strong>Feedback:</strong> {result.feedback}
                        </div>
                        {result.strengths && (
                          <div className="text-sm text-gray-600">
                            <strong>Strengths:</strong> {result.strengths}
                          </div>
                        )}
                        {result.improvements && (
                          <div className="text-sm text-gray-600">
                            <strong>Improvements:</strong> {result.improvements}
                          </div>
                        )}
                        {result.aiScore && (
                          <div className="text-sm text-gray-600">
                            <strong>AI Score:</strong> {result.aiScore}
                          </div>
                        )}
                      </div>
                      
                      {/* Enhanced feedback display */}
                      {result.keyConcepts && result.keyConcepts.length > 0 && (
                        <div className="mt-2 text-xs text-gray-500">
                          <strong>Key Concepts:</strong> {result.keyConcepts.join(', ')}
                        </div>
                      )}
                      
                      {result.strengths && result.strengths.length > 0 && (
                        <div className="mt-1 text-xs text-green-600">
                          <strong>Strengths:</strong> {result.strengths.join(', ')}
                        </div>
                      )}
                      
                      {result.improvements && result.improvements.length > 0 && (
                        <div className="mt-1 text-xs text-blue-600">
                          <strong>Improvements:</strong> {result.improvements.join(', ')}
                        </div>
                      )}
                      
                      {/* Grammar and Writing Assessment */}
                      {result.grammar && (
                        <div className="mt-3 p-3 bg-gray-50 rounded-lg">
                          <div className="flex items-center justify-between mb-2">
                            <h4 className="text-sm font-semibold text-gray-700">📝 Writing & Grammar Assessment</h4>
                            <span className={`px-2 py-1 rounded text-xs font-medium ${
                              result.grammar.score >= 80 ? 'bg-green-100 text-green-700' :
                              result.grammar.score >= 60 ? 'bg-yellow-100 text-yellow-700' :
                              'bg-red-100 text-red-700'
                            }`}>
                              Grammar: {result.grammar.score}%
                            </span>
                          </div>
                          
                          {result.grammar.issues && result.grammar.issues.length > 0 && (
                            <div className="mb-2">
                              <div className="text-xs text-red-600 font-medium">Issues Found:</div>
                              <ul className="text-xs text-red-600 ml-4">
                                {result.grammar.issues.map((issue, idx) => (
                                  <li key={idx}>• {issue}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          
                          {result.grammar.suggestions && result.grammar.suggestions.length > 0 && (
                            <div className="mb-2">
                              <div className="text-xs text-blue-600 font-medium">Grammar Suggestions:</div>
                              <ul className="text-xs text-blue-600 ml-4">
                                {result.grammar.suggestions.map((suggestion, idx) => (
                                  <li key={idx}>• {suggestion}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                      
                      {/* Writing Quality Assessment */}
                      {result.writing && (
                        <div className="mt-2 p-3 bg-blue-50 rounded-lg">
                          <h4 className="text-sm font-semibold text-gray-700 mb-2">✍️ Writing Quality</h4>
                          
                          {result.writing.clarity && (
                            <div className="mb-1">
                              <span className="text-xs font-medium text-gray-600">Clarity:</span>
                              <span className="text-xs text-gray-700 ml-2">{result.writing.clarity}</span>
                            </div>
                          )}
                          
                          {result.writing.organization && (
                            <div className="mb-1">
                              <span className="text-xs font-medium text-gray-600">Organization:</span>
                              <span className="text-xs text-gray-700 ml-2">{result.writing.organization}</span>
                            </div>
                          )}
                          
                          {result.writing.vocabulary && (
                            <div className="mb-1">
                              <span className="text-xs font-medium text-gray-600">Vocabulary:</span>
                              <span className="text-xs text-gray-700 ml-2">{result.writing.vocabulary}</span>
                            </div>
                          )}
                        </div>
                      )}
                      
                      {/* Sentence Structure Assessment */}
                      {result.sentenceStructure && (
                        <div className="mt-2 p-3 bg-purple-50 rounded-lg">
                          <div className="flex items-center justify-between mb-2">
                            <h4 className="text-sm font-semibold text-gray-700">📝 Sentence Structure</h4>
                            <span className={`px-2 py-1 rounded text-xs font-medium ${
                              result.sentenceStructure.score >= 80 ? 'bg-green-100 text-green-700' :
                              result.sentenceStructure.score >= 60 ? 'bg-yellow-100 text-yellow-700' :
                              'bg-red-100 text-red-700'
                            }`}>
                              Structure: {result.sentenceStructure.score}%
                            </span>
                          </div>
                          
                          {result.sentenceStructure.completeness && (
                            <div className="mb-1">
                              <span className="text-xs font-medium text-gray-600">Completeness:</span>
                              <span className="text-xs text-gray-700 ml-2">{result.sentenceStructure.completeness}</span>
                            </div>
                          )}
                          
                          {result.sentenceStructure.formation && (
                            <div className="mb-1">
                              <span className="text-xs font-medium text-gray-600">Formation:</span>
                              <span className="text-xs text-gray-700 ml-2">{result.sentenceStructure.formation}</span>
                            </div>
                          )}
                          
                          {result.sentenceStructure.punctuation && (
                            <div className="mb-1">
                              <span className="text-xs font-medium text-gray-600">Punctuation:</span>
                              <span className="text-xs text-gray-700 ml-2">{result.sentenceStructure.punctuation}</span>
                            </div>
                          )}
                          
                          {result.sentenceStructure.issues && result.sentenceStructure.issues.length > 0 && (
                            <div className="mb-2">
                              <div className="text-xs text-red-600 font-medium">Structure Issues:</div>
                              <ul className="text-xs text-red-600 ml-4">
                                {result.sentenceStructure.issues.map((issue, idx) => (
                                  <li key={idx}>• {issue}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          
                          {result.sentenceStructure.suggestions && result.sentenceStructure.suggestions.length > 0 && (
                            <div className="mb-2">
                              <div className="text-xs text-blue-600 font-medium">Sentence Suggestions:</div>
                              <ul className="text-xs text-blue-600 ml-4">
                                {result.sentenceStructure.suggestions.map((suggestion, idx) => (
                                  <li key={idx}>• {suggestion}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                      
                      {result.confidence && (
                        <div className="mt-1 text-xs text-gray-500">
                          <strong>Confidence:</strong> {result.confidence}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <button
              onClick={onBack}
              className="px-6 py-3 bg-pink-600 text-white rounded-lg hover:bg-pink-700 transition-colors font-medium"
            >
              Back to Dashboard
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-pink-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-4xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-bold text-pink-700">{quiz.name}</h1>
              <div className="text-sm text-gray-600">Question {currentQuestionIndex + 1} of {totalQuestions}</div>
            </div>
            {timeRemaining && (
              <div className="text-lg font-bold text-pink-600">
                ⏰ {timeRemaining}
              </div>
            )}
            {quiz.timeMode === 'unlimited' && (
              <div className="text-lg font-bold text-green-600">
                ⏰ Unlimited Time
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Question Content */}
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="bg-white rounded-2xl p-8 shadow-lg">
          <div className="mb-6">
            <div className="flex items-center gap-2 mb-4">
              <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                currentQuestion.type === 'mc' 
                  ? 'bg-blue-100 text-blue-700' 
                  : 'bg-green-100 text-green-700'
              }`}>
                {currentQuestion.type === 'mc' ? '🔘 Multiple Choice' : '📝 Essay'}
              </span>
              <span className="text-sm text-gray-500">{currentQuestion.points || 1} point{currentQuestion.points !== 1 ? 's' : ''}</span>
            </div>
            
            <h2 className="text-xl font-semibold text-gray-800 mb-6">
              {currentQuestion.question}
            </h2>

            {currentQuestion.type === 'mc' ? (
              <div className="space-y-3">
                {currentQuestion.options.map((option, index) => (
                  <label key={index} className="flex items-center p-4 border border-gray-200 rounded-lg hover:border-pink-300 cursor-pointer transition-colors">
                    <input
                      type="radio"
                      name={`question_${currentQuestion.id}`}
                      value={index}
                      checked={answers[currentQuestion.id] === index}
                      onChange={() => handleAnswerChange(currentQuestion.id, index)}
                      className="mr-3 text-pink-600 focus:ring-pink-500"
                    />
                    <span className="text-gray-700">{option}</span>
                  </label>
                ))}
              </div>
            ) : (
              <div>
                <textarea
                  value={answers[currentQuestion.id] || ''}
                  onChange={(e) => handleAnswerChange(currentQuestion.id, e.target.value)}
                  placeholder="Type your answer here (maximum 25 words)..."
                  className={`w-full p-4 border rounded-lg focus:ring-2 focus:ring-pink-500 focus:border-pink-500 resize-none ${
                    getWordCount(answers[currentQuestion.id] || '') > 25 
                      ? 'border-red-300 bg-red-50' 
                      : 'border-gray-200'
                  }`}
                  rows={6}
                />
                <div className="flex items-center justify-between mt-2">
                  <div className={`text-sm ${
                    getWordCount(answers[currentQuestion.id] || '') > 25 
                      ? 'text-red-500' 
                      : 'text-gray-500'
                  }`}>
                    Words: {getWordCount(answers[currentQuestion.id] || '')}/25
                  </div>
                  {getWordCount(answers[currentQuestion.id] || '') > 25 && (
                    <div className="text-red-500 text-sm font-medium flex items-center gap-1">
                      <span>⚠️</span> Exceeds word limit
                    </div>
                  )}
                </div>
                <div className="text-xs text-gray-400 mt-1">
                  Your answer will be checked by AI for semantic similarity with the teacher's reference answer.
                </div>
              </div>
            )}
          </div>

          {/* Navigation */}
          <div className="flex justify-between items-center pt-6 border-t">
            {/* Previous Button - only show if allowGoBack is true */}
            {quiz.allowGoBack ? (
            <button
              onClick={previousQuestion}
              disabled={currentQuestionIndex === 0}
              className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Previous
            </button>
            ) : (
              <div></div> // Empty div to maintain layout
            )}
            
            <div className="text-sm text-gray-500">
              {Object.keys(answers).length} of {totalQuestions} answered
            </div>
            
            {/* Next Button - disable if skip is disabled and no answer provided */}
            {(() => {
              const currentAnswer = currentQuestion ? answers[currentQuestion.id] : null
              const hasAnswer = currentAnswer !== undefined && currentAnswer !== null && currentAnswer !== ''
              const shouldDisableNext = !quiz.allowSkip && !hasAnswer
              
              return (
            <button
              onClick={nextQuestion}
                  disabled={currentQuestionIndex === totalQuestions - 1 ? submitting : shouldDisableNext}
                  className={`px-4 py-2 rounded-lg transition-colors ${
                    currentQuestionIndex === totalQuestions - 1 
                      ? (submitting ? 'bg-gray-300 text-gray-600 cursor-not-allowed' : 'bg-pink-600 text-white hover:bg-pink-700') 
                      : shouldDisableNext 
                        ? 'bg-gray-300 text-gray-600 cursor-not-allowed' 
                        : 'bg-pink-600 text-white hover:bg-pink-700'
                  }`}
            >
              {currentQuestionIndex === totalQuestions - 1 ? (submitting ? 'Submitting…' : 'Submit Quiz') : 'Next'}
            </button>
              )
            })()}
          </div>
        </div>
      </div>
    </div>
  )
}
