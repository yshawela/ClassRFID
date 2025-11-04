// Utility: Format string to Title Case, trim, and normalize spaces
function formatTitleCase(str) {
  if (!str) return '';
  return str
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, c => c.toUpperCase());
}

// Utility: Format name for leaderboard as "Last Name, First Name Middle Initial."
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
import React, { useState, useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { useClassData } from '../contexts/ClassDataContext'
import { useQuiz } from '../contexts/QuizContext' 
import StudentQuiz from './StudentQuiz';

// Icons and FeatureCard to match reference style
function CameraIcon({ className = '' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M9 6.5h6l1 1.5h2a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2h2l1-1.5z"/>
      <circle cx="12" cy="14" r="4" fill="white"/>
      <circle cx="12" cy="14" r="2.2" />
    </svg>
  )
}

function PencilIcon({ className = '' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M3 17.25V21h3.75L18.81 8.94l-3.75-3.75L3 17.25z"/>
      <path d="M20.71 7.04a1 1 0 0 0 0-1.41L18.37 3.29a1 1 0 0 0-1.41 0l-1.34 1.34 3.75 3.75 1.34-1.34z"/>
    </svg>
  )
}

function DocumentIcon({ className = '' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M6 2h7l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"/>
      <rect x="8" y="11" width="8" height="1.8" fill="white"/>
      <rect x="8" y="14" width="8" height="1.8" fill="white"/>
      <rect x="8" y="17" width="6" height="1.8" fill="white"/>
    </svg>
  )
}

function FeatureCard({ label, Icon, onClick, small }) {
  return (
    <button
      onClick={onClick}
      className={`group flex flex-col items-center justify-center w-full h-24 sm:h-28 md:h-36 lg:h-44 bg-white rounded-[20px] shadow-md border border-pink-100 hover:border-pink-300 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 ease-in-out ${small ? 'py-2' : ''}`}
    >
      <div className={`w-10 h-10 sm:w-12 sm:h-12 md:w-14 md:h-14 rounded-full bg-pink-600 shadow-md flex items-center justify-center text-white mb-2 ${small ? 'scale-85' : ''}`}>
        <Icon className={`w-6 h-6 sm:w-7 sm:h-7 md:w-8 md:h-8 text-white ${small ? 'scale-85' : ''}`} />
      </div>
  <div className={`text-xs sm:text-sm md:text-base font-extrabold text-pink-700 text-center tracking-tight ${small ? 'text-[0.85rem]' : ''}`}>{formatTitleCase(label)}</div>
    </button>
  )
}

// Smart Notice Component
function SmartNoticeCard({ notices, isMobile = false }) {
  const getColorClasses = (color) => {
    switch (color) {
      case 'red':
        return 'bg-red-50 border-red-200 text-red-700';
      case 'yellow':
        return 'bg-yellow-50 border-yellow-200 text-yellow-700';
      case 'green':
        return 'bg-green-50 border-green-200 text-green-700';
      default:
        return 'bg-pink-50 border-pink-200 text-pink-700';
    }
  };

  const getTextColor = (color) => {
    switch (color) {
      case 'red':
        return 'text-red-600';
      case 'yellow':
        return 'text-yellow-600';
      case 'green':
        return 'text-green-600';
      default:
        return 'text-pink-600';
    }
  };

  if (!notices || notices.length === 0) {
    return (
      <div className="bg-white rounded-2xl shadow-lg" style={{ padding: isMobile ? '1rem' : '1.25rem' }}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-pink-700">Daily Notice</h3>
        </div>
        <div className="p-4 bg-green-50 rounded-lg border border-green-200 text-center">
          <div className="text-green-600 text-2xl mb-2">🟢</div>
          <div className="font-medium text-green-700 mb-1">All caught up!</div>
          <div className="text-sm text-green-600">No urgent tasks or deadlines at the moment.</div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl shadow-lg" style={{ padding: isMobile ? '1rem' : '1.25rem' }}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-bold text-pink-700">Daily Notice</h3>
        {notices.length > 3 && (
          <button className="text-sm text-pink-600 hover:text-pink-700 font-medium">
            +{notices.length - 3} more
          </button>
        )}
      </div>
      <div className="space-y-3">
        {notices.slice(0, 3).map((notice, index) => {
          // Hide action button for attendance notices
          let showAction = notice.type !== 'attendance' && !!notice.action;
          
          return (
            <div key={index} className={`py-2 px-4 rounded-lg border ${getColorClasses(notice.color)}`}>
              <div className="flex items-start gap-3">
                <div className="text-xl">{notice.icon}</div>
                <div className="flex-1">
                  <div className="font-medium">{notice.title}</div>
                  {notice.message && (
                    <div className="text-sm mt-0.5" style={{ opacity: 0.8 }}>{notice.message}</div>
                  )}
                  {showAction && (
                    <button className={`text-xs font-medium mt-1.5 ${getTextColor(notice.color)} hover:underline`}>
                      {notice.action}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Smart Daily Notice System
function generateSmartNotices(studentEmail, selectedClass, quizzes, attemptedQuizIds, attendanceRecords, activeSessions, getActiveSession, isClassActive, sessionReports) {
  if (!selectedClass || !studentEmail) return [];
  
  const notices = [];
  const student = selectedClass.students?.find(s => s.email === studentEmail);
  if (!student) return [];

  // 1. ATTENDANCE ALERTS - Check for ongoing live session without check-in
  const isLive = isClassActive(selectedClass.id);
  if (isLive) {
    const activeSession = getActiveSession(selectedClass.id);
    const today = new Date().toISOString().split('T')[0];
    const recordKey = `${selectedClass.id}-${today}`;
    const todayAttendance = attendanceRecords?.[recordKey];
    const hasCheckedIn = todayAttendance?.[student.id];
    
    if (activeSession && !hasCheckedIn) {
      const sessionStart = activeSession.startTime ? new Date(activeSession.startTime) : new Date();
      const minutesLate = (new Date() - sessionStart) / (1000 * 60);
      
      notices.push({
        type: 'attendance',
        priority: 1,
        urgency: 'urgent',
        icon: '🔴',
        title: minutesLate > 15 ? "You're late! Join your ongoing class session now" : "Class Started",
        message: "",
        action: "Check In",
        color: 'red'
      });
    }
  }

  // 2. QUIZ NOTICES - Only show one notice per quiz, prioritizing: Live > Due soon > Missed
  const now = new Date();
  const quizNotices = [];
  quizzes.forEach(quiz => {
    const title = quiz && quiz.title ? quiz.title : 'Untitled quiz';
    const hasAttempted = attemptedQuizIds.includes(quiz.id);
    if (hasAttempted) return;

    // Robust quiz state detection
    let isActive = !!quiz.isActive;
    let dueSoon = false;
    let closed = false;
    let timeLeftStr = '';
    let deadline = null;
    let hasValidDeadline = false;
    if (quiz.timeLimit && quiz.deployedAt) {
      const deployed = new Date(quiz.deployedAt);
      if (!isNaN(deployed.getTime())) {
        deadline = new Date(deployed.getTime() + (quiz.timeLimit * 60 * 1000));
        hasValidDeadline = !isNaN(deadline.getTime());
        if (hasValidDeadline) {
          const msLeft = deadline - now;
          if (msLeft > 0) {
            isActive = true;
            if (msLeft < 24 * 60 * 60 * 1000) dueSoon = true;
            const hours = Math.floor(msLeft / (1000 * 60 * 60));
            const mins = Math.floor((msLeft % (1000 * 60 * 60)) / (1000 * 60));
            timeLeftStr = `${hours > 0 ? hours + 'h ' : ''}${mins}m remaining`;
          } else {
            isActive = false;
            closed = true;
          }
        }
      }
    } else {
      // If no timeLimit/deployedAt, rely on isActive flag only
      if (quiz.isActive) {
        isActive = true;
        closed = false;
      } else {
        isActive = false;
        closed = true;
      }
    }

    // Only show 'missed' if quiz is truly closed (not active, has valid deadline, and deadline is in the past)
    if (isActive) {
      quizNotices.push({
        type: 'quiz-live',
        priority: 1,
        icon: '🟡',
        title: `${title}${timeLeftStr ? ' — ' + timeLeftStr : ''}`,
        message: '',
        action: 'Take Quiz',
        color: 'yellow',
        quizId: quiz.id
      });
      return;
    }
    if (dueSoon) {
      quizNotices.push({
        type: 'quiz-due-soon',
        priority: 2,
        icon: '🟡',
        title: `${title} — due soon`,
        message: 'This quiz closes in less than 24 hours.',
        action: 'Take Quiz',
        color: 'yellow',
        quizId: quiz.id
      });
      return;
    }
    if (closed && hasValidDeadline && deadline < now) {
      quizNotices.push({
        type: 'quiz-missed',
        priority: 3,
        icon: '🔴',
        title: `Quiz missed: ${title}`,
        message: 'This quiz is now closed. Check your progress and stay updated.',
        color: 'red',
        quizId: quiz.id
      });
      return;
    }
    // If closed but no valid deadline, do not show missed notice (prevents false positives)
  });
  quizNotices.sort((a, b) => a.priority - b.priority);
  notices.push(...quizNotices);

  // 4. ATTENDANCE STREAK WARNINGS - Only when there are 2+ back-to-back 'Absent' statuses
  if (Array.isArray(sessionReports) && sessionReports.length >= 2) {
    // Sort sessions by end/start time to ensure chronological order
    const sessionsSorted = sessionReports.slice().sort((a, b) => {
      const da = new Date(a.endedAt || a.startedAt || 0);
      const db = new Date(b.endedAt || b.startedAt || 0);
      return da - db;
    });

    // Count consecutive absences starting from the most recent session
    let consecutiveStreak = 0;
    for (let i = sessionsSorted.length - 1; i >= 0; i--) {
      const report = sessionsSorted[i];
      const studentRecord = report?.students?.find(s => s.id === student.id);
      const status = (studentRecord?.status || '').toString().trim().toLowerCase();
      if (status === 'absent') {
        consecutiveStreak += 1;
      } else {
        break; // stop at the first non-absent from the end
      }
    }

    if (consecutiveStreak >= 2) {
      notices.push({
        type: 'attendance',
        priority: 2,
        urgency: 'pending',
        icon: '🟡',
        title: `${consecutiveStreak} consecutive absences`,
        message: "Please reconnect with your teacher and catch up on missed content.",
        color: 'yellow'
      });
    }
  }

  // 5. PERFORMANCE UPDATES - Check for recent achievements
  // This would be enhanced based on your badge/achievement system
  // For now, placeholder for when badges are earned
  
  // Sort by priority (urgent first) and limit to 3 notices
  return notices
    .sort((a, b) => a.priority - b.priority)
    .slice(0, 3);
}

export default function StudentHome() {
  const { user, logout } = useAuth();
  const { classes, getStudentClasses, attendanceRecords, getSessionReports, isClassActive, activeSessions, getActiveSession, isConnected } = useClassData();
  const { getDeployedQuizzesForClass, getAllDeployedQuizzesForClass, getArchivedQuizzesForClass, getStudentAttempts, getTimeRemaining, canStudentTakeQuiz } = useQuiz();
  const [selectedClassId, setSelectedClassId] = useState(null);
  const [selectedClassView, setSelectedClassView] = useState('default');
  const [badgeUpdateKey, setBadgeUpdateKey] = useState(0);
  
  // Always get the current class data from context to ensure real-time updates
  const selectedClass = selectedClassId ? Object.values(classes).flat().find(c => c.id === selectedClassId) : null;
  
  // Debug: Log when selectedClass changes and force badge re-render
  useEffect(() => {
    console.log('StudentHome - selectedClass updated:', selectedClass);
    if (selectedClass) {
      console.log('StudentHome - badges:', selectedClass.badges);
      console.log('StudentHome - goals:', selectedClass.goals);
      setBadgeUpdateKey(prev => prev + 1); // Force re-render when class data changes
    }
  }, [selectedClass]);
  
  // Force re-render when badges change to ensure calculations are updated
  useEffect(() => {
    if (selectedClass?.badges) {
      setBadgeUpdateKey(prev => prev + 1);
    }
  }, [selectedClass?.badges]);
  const [selectedQuiz, setSelectedQuiz] = useState(null);
  const [resultsOverlayQuiz, setResultsOverlayQuiz] = useState(null);
  const [enrolledClasses, setEnrolledClasses] = useState([]);
  // Sidebar open state for mobile
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Auto-select first class if none selected
  useEffect(() => {
    if (!selectedClassId && enrolledClasses.length > 0) {
      setSelectedClassId(enrolledClasses[0].id);
    }
  }, [selectedClassId, enrolledClasses]);
  // Track mobile viewport to gate rendering of mobile-only controls
  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? window.innerWidth < 768 : true);
  // Real-time update polling
  const [lastUpdate, setLastUpdate] = useState(Date.now());

  useEffect(() => {
    if (user?.email) {
      console.log('StudentHome: User email:', user.email);
      console.log('StudentHome: Available classes:', Object.values(classes).flat().map(c => ({ name: c.name, students: c.students?.map(s => s.email) })));
      const enrolled = getStudentClasses(user.email);
      console.log('StudentHome: Updated enrolled classes for', user.email, ':', enrolled.map(c => c.name));
      setEnrolledClasses(enrolled);
    } else {
      console.log('StudentHome: No user email available');
    }
  }, [user?.email, classes, getStudentClasses]);
  // On mobile, open sidebar by default if no class is selected
  useEffect(() => {
    if (window.innerWidth < 768) {
      setSidebarOpen(!selectedClass);
    } else {
      setSidebarOpen(false);
    }
  }, [selectedClass]);
  // Listen to resize to keep isMobile accurate and avoid desktop showing mobile controls
  useEffect(() => {
    const onResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (!mobile) setSidebarOpen(false);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Polling effect for real-time updates
  useEffect(() => {
    const interval = setInterval(() => {
      setLastUpdate(Date.now())
    }, 2000) // Poll every 2 seconds

    return () => clearInterval(interval)
  }, [])

  // Helper: format times like "15:00" to "3:00 PM"
  const formatTime = (timeString) => {
    if (!timeString) return timeString;
    if (timeString.includes('AM') || timeString.includes('PM')) return timeString;
    const [h, m] = timeString.split(':');
    const hour = parseInt(h, 10);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
    return `${displayHour}:${m} ${ampm}`;
  };

  const handleLogout = () => {
    if (window.confirm('Are you sure you want to logout?')) {
      logout();
    }
  };

  // Generate smart notices for selected class
  const smartNotices = selectedClass && user?.email ? generateSmartNotices(
    user.email,
    selectedClass,
    getAllDeployedQuizzesForClass?.(selectedClass.id) || [],
    (getStudentAttempts?.(user.email) || []).map(att => att.quizId).filter((id, idx, arr) => arr.indexOf(id) === idx),
    attendanceRecords,
    activeSessions,
    getActiveSession,
    isClassActive,
    getSessionReports?.(selectedClass.id) || []
  ) : [];

  return (
    <div className="min-h-screen bg-pink-50 relative">
      {/* Add custom CSS animations */}
      <style jsx>{`
        @keyframes fadeInSlide {
          0% {
            opacity: 0;
            transform: translateY(-10px);
            background-color: rgb(219 234 254);
          }
          50% {
            background-color: rgb(187 247 208);
          }
          100% {
            opacity: 1;
            transform: translateY(0);
            background-color: transparent;
          }
        }
        @keyframes pointsCounter {
          0% {
            transform: scale(1);
          }
          50% {
            transform: scale(1.1);
          }
          100% {
            transform: scale(1);
          }
        }
      `}</style>
      {/* Mobile: Sidebar toggle button (hamburger) */}

      {/* Class Indicator Banner */}
      {selectedClass && (
        <div className="w-full flex items-center justify-center py-2 bg-pink-100/60 border-b border-pink-200 text-pink-700 font-bold text-lg tracking-wide shadow-sm" style={{letterSpacing: '0.01em'}}>
          {formatTitleCase(selectedClass.name)}
        </div>
      )}
      {isMobile && !sidebarOpen && (
        <button
          className="md:hidden fixed bottom-4 left-4 z-40 bg-pink-600 text-white rounded-full shadow-lg p-3 focus:outline-none focus:ring-2 focus:ring-pink-400 transition-transform duration-150 hover:scale-105 active:scale-95"
          aria-label="Open sidebar"
          onClick={() => setSidebarOpen(true)}
          style={{ boxShadow: '0 4px 16px 0 rgba(255, 0, 128, 0.15)' }}
        >
          <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
      )}
      {/* Sidebar: Responsive */}
      <aside
        className={`z-30 fixed top-4 left-0 bottom-4 w-64 max-w-full bg-white/90 backdrop-blur-sm shadow-xl border border-pink-100 flex flex-col overflow-hidden rounded-2xl transition-all duration-300 ease-in-out ml-2 md:ml-0
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
        md:translate-x-0 md:top-3 md:left-4 md:bottom-3 md:w-64 md:max-w-xs`}
        style={{
          boxShadow: '0 8px 32px 0 rgba(255, 0, 128, 0.08)',
        }}
      >
        <div className="flex flex-col h-full pt-6 px-6 pb-8">
          {/* Mobile: Close button aligned with COURSES label */}
          <div className="flex items-center justify-between mb-3">
            <div className="text-xs font-semibold text-pink-700 uppercase tracking-wide">Courses</div>
            {isMobile && sidebarOpen && (
              <button
                className="md:hidden text-pink-600 bg-pink-50 rounded-full p-1.5 shadow focus:outline-none focus:ring-2 focus:ring-pink-400 transition-transform duration-150 hover:scale-105 active:scale-95"
                aria-label="Close sidebar"
                onClick={() => setSidebarOpen(false)}
                style={{ boxShadow: '0 4px 16px 0 rgba(255, 0, 128, 0.10)' }}
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
          <div className="flex-1 space-y-2 overflow-y-auto pr-1">
            {enrolledClasses.length > 0 ? (
              <>
                <div className="text-xs text-gray-500 px-2 py-1 bg-gray-50 rounded">
                  {enrolledClasses.length} class{enrolledClasses.length !== 1 ? 'es' : ''} enrolled
                </div>
                {enrolledClasses.map((c) => {
                const isActive = isClassActive(c.id)
                return (
                  <button
                    key={c.id}
                    onClick={() => {
                      setSelectedClassId(c.id);
                      setSidebarOpen(false); // Hide sidebar on mobile after selecting
                    }}
                    className={`w-full text-left px-4 py-3 rounded-xl border transition-all relative ${
                      selectedClass?.id === c.id
                        ? 'bg-pink-100/80 border-pink-300 text-pink-700 shadow-md'
                        : 'bg-white hover:bg-pink-50 border-pink-200 text-gray-700 hover:shadow'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold truncate">{formatTitleCase(c.name)}</div>
                        <div className="text-xs text-gray-500 truncate">{formatTitleCase(c.teacher || c.teacherName) || 'Teacher'}</div>
                      </div>
                      {isActive && (
                        <div className="ml-2 flex-shrink-0">
                          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                            <span className="w-1.5 h-1.5 bg-green-400 rounded-full mr-1"></span>
                            Active
                          </span>
                        </div>
                      )}
                    </div>
                  </button>
                )
              })}
              </>
            ) : (
              <div className="text-xs text-gray-500 italic py-6 text-center">No classes yet. Your teacher will add you.</div>
            )}
          </div>
          <div className="pt-3 mt-3 border-t border-pink-100">
            <button
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
            >
              <span>🔒</span> Logout
            </button>
          </div>
        </div>
      </aside>
      {/* Mobile: Collapsed sidebar indicator (thin bar) outside aside to remain visible when sidebar is translated */}
      {isMobile && !sidebarOpen && (
        <div
          className="md:hidden fixed top-1/2 left-0 -translate-y-1/2 z-20 w-2 h-16 bg-pink-400 rounded-r-2xl cursor-pointer opacity-90"
          onClick={() => setSidebarOpen(true)}
          style={{ boxShadow: '0 2px 8px rgba(255, 0, 128, 0.15)' }}
          title="Open sidebar"
        />
      )}
      {/* Mobile: Backdrop blur overlay when sidebar is open (keeps card shadows/brightness intact) */}
      {isMobile && sidebarOpen && (
        <div
          className="md:hidden fixed inset-0 z-20 backdrop-blur-sm bg-transparent transition-opacity"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}
      {/* Main Content: Responsive layout, margin for sidebar on desktop, full width on mobile */}
      <div
        className={`transition-all duration-300 ease-in-out min-h-screen flex flex-col px-2 sm:px-3 md:px-4 lg:px-6 pt-3 sm:pt-4 md:ml-72`}
        style={{ minHeight: '100vh' }}
      >
        {/* Welcome Banner - full width across right content area */}
        {selectedClassView === 'default' && !selectedQuiz && (
          <div className="w-full rounded-2xl px-4 sm:px-5 md:px-6 py-3 sm:py-4 md:py-5 shadow-lg bg-gradient-to-r from-pink-600 to-pink-700 text-white relative mb-4 md:mb-6 min-h-[64px] sm:min-h-[72px] transition-all duration-300 ease-in-out" style={{ textShadow: '0 1px 3px rgba(0,0,0,0.3)' }}>
            <div className="relative z-10">
              <div className="text-xs sm:text-sm opacity-90 mb-1 sm:mb-2">
                {new Date().toLocaleDateString('en-US', {
                  weekday: 'long',
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </div>
              <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold leading-snug break-words">Welcome back, {user?.username || 'Student'}!</h1>
              <div className="flex items-center justify-between mt-1">
                <p className="text-pink-100 text-xs sm:text-sm md:text-base">Always stay updated in your student portal</p>
              </div>
              <div className="mt-2 text-xs text-pink-200">
                Email: {user?.email || 'Not logged in'} | Classes: {enrolledClasses.length}
              </div>
            </div>
            <div className="pointer-events-none absolute right-2 top-2 w-24 sm:w-28 md:w-32 aspect-square opacity-15">
              <div className="w-full h-full bg-white/90 rounded-3xl rotate-12 flex items-center justify-center text-3xl sm:text-4xl md:text-5xl">🎓</div>
            </div>
          </div>
        )}

        <div className="flex flex-col lg:flex-row h-full min-h-screen">
          {/* Main content area (center/right) */}
            <div className="flex flex-col w-full xl:w-2/3 h-full overflow-y-auto p-2 sm:p-4 md:p-5 space-y-5 md:space-y-6 rounded-2xl">
            {/* Main Cards Area (or selected views) */}
            <div className="flex-1 space-y-6">
              {selectedQuiz ? (
                <div className="rounded-2xl bg-white shadow-lg p-0 overflow-hidden">
                  <StudentQuiz quiz={selectedQuiz} onBack={() => setSelectedQuiz(null)} />
                </div>
              ) : selectedClass ? (
                <div className="space-y-6">
                  {/* Daily Notice - Above boxes for ALL screens except desktop (xl) */}
                  {selectedClassView === 'default' && (
                    <div className="xl:hidden">
                      <SmartNoticeCard notices={smartNotices} isMobile={true} />
                    </div>
                  )}

                  {/* 3 Feature Cards - Fully Responsive Horizontal Row */}
                  {selectedClassView === 'default' && (
                    <div className="w-full flex justify-center">
                      <div className="w-full max-w-[1100px] flex gap-4 md:gap-4 lg:gap-5 xl:gap-6">
                        <div className="flex-1 min-w-[90px] max-w-[370px] sm:min-w-[120px] sm:max-w-[250px] md:min-w-[160px] md:max-w-[370px]">
                          <FeatureCard label="Quizzes" Icon={CameraIcon} onClick={() => setSelectedClassView('quizzes')} small={window.innerWidth < 640} />
                        </div>
                        <div className="flex-1 min-w-[90px] max-w-[370px] sm:min-w-[120px] sm:max-w-[250px] md:min-w-[160px] md:max-w-[370px]">
                          <FeatureCard label="Leaderboard" Icon={PencilIcon} onClick={() => setSelectedClassView('leaderboard')} small={window.innerWidth < 640} />
                        </div>
                        <div className="flex-1 min-w-[90px] max-w-[370px] sm:min-w-[120px] sm:max-w-[250px] md:min-w-[160px] md:max-w-[370px]">
                          <FeatureCard label="Badges" Icon={DocumentIcon} onClick={() => setSelectedClassView('badges')} small={window.innerWidth < 640} />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Attendance Section: below feature cards, only on overview */}
                  {selectedClassView === 'default' && selectedClass && (
                    <AttendanceSection
                      classData={selectedClass}
                      studentEmail={user?.email}
                      attendanceRecords={attendanceRecords}
                      sessionReports={getSessionReports?.(selectedClass.id) || []}
                    />
                  )}

                  {/* Quizzes page-like view when selected */}
                  {selectedClassView === 'quizzes' && (
                    <div className="animate-fadeIn">
                      <QuizzesSection
                        selectedClass={selectedClass}
                        userEmail={user?.email}
                        getDeployedQuizzesForClass={getDeployedQuizzesForClass}
                        getAllDeployedQuizzesForClass={getAllDeployedQuizzesForClass}
                        getArchivedQuizzesForClass={getArchivedQuizzesForClass}
                        getStudentAttempts={getStudentAttempts}
                        getTimeRemaining={getTimeRemaining}
                        canStudentTakeQuiz={canStudentTakeQuiz}
                        onBack={() => setSelectedClassView('default')}
                        onTakeQuiz={(quiz) => {
                          if (quiz?.showPastResults) setResultsOverlayQuiz(quiz);
                          else setSelectedQuiz(quiz);
                        }}
                      />
                    </div>
                  )}
                  {/* Leaderboard view */}
                  {selectedClassView === 'leaderboard' && (
                    <div className="animate-fadeIn">
                      <LeaderboardSection
                        selectedClass={selectedClass}
                        userEmail={user?.email}
                        onBack={() => setSelectedClassView('default')}
                      />
                    </div>
                  )}
                  {/* Badges view */}
                  {selectedClassView === 'badges' && (
                    <div className="animate-fadeIn">
                      <BadgesSection
                        key={`badges-${selectedClass?.id}-${badgeUpdateKey}`}
                        selectedClass={selectedClass}
                        userEmail={user?.email}
                        onBack={() => setSelectedClassView('default')}
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-white rounded-2xl p-8 shadow-lg text-center">
                  <div className="text-6xl mb-4">📚</div>
                  <div className="text-xl font-bold text-pink-700">Select a class from the left</div>
                  <div className="text-sm text-gray-600 mt-2">Your available quizzes and goals will appear here.</div>
                </div>
              )}
            </div>
            {/* Mobile & Medium: Schedule below content - hidden in tab views */}
            {selectedClassView === 'default' && !selectedQuiz && (
              <div className="xl:hidden mt-4 space-y-4 transition-all duration-300 ease-in-out">
                {/* Schedule Card (mobile & medium) */}
                {selectedClass?.sessions?.length ? (
                  <div className="bg-white rounded-2xl p-4 shadow-lg">
                    <h3 className="text-lg font-bold text-pink-700 mb-4">Schedule</h3>
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr className="border-b border-pink-200">
                            <th className="text-left py-2 px-2 font-semibold text-pink-700">Day</th>
                            <th className="text-left py-2 px-2 font-semibold text-pink-700">Start Time</th>
                            <th className="text-left py-2 px-2 font-semibold text-pink-700">End Time</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedClass.sessions.map((s, i) => (
                            <tr key={i} className="border-b border-pink-100">
                              <td className="py-2 px-2 text-gray-800">{s.day}</td>
                              <td className="py-2 px-2 text-gray-800">{formatTime(s.startTime)}</td>
                              <td className="py-2 px-2 text-gray-800">{formatTime(s.endTime)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </div>
          {/* Overlay: Past results attempts */}
          {resultsOverlayQuiz && (
            <StudentQuiz quiz={resultsOverlayQuiz} onBack={() => setResultsOverlayQuiz(null)} />
          )}
          {/* Right sidebar: Schedule and Daily Notice on large screens (≥1200px) - hidden in tab views */}
          {selectedClassView === 'default' && !selectedQuiz && (
            <div className="hidden xl:block w-96 flex-shrink-0 pl-4 pt-4 h-full transition-all duration-300 ease-in-out">
              <div className="sticky top-6 space-y-6">
                {/* Daily Notice Card (desktop) - Now first */}
                <SmartNoticeCard notices={smartNotices} isMobile={false} />

                {/* Schedule Card (desktop) - Now second */}
                {selectedClass?.sessions?.length ? (
                  <div className="bg-white rounded-2xl p-5 shadow-lg">
                    <h3 className="text-lg font-bold text-pink-700 mb-4">Schedule</h3>
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr className="border-b border-pink-200">
                            <th className="text-left py-2 px-2 font-semibold text-pink-700">Day</th>
                            <th className="text-left py-2 px-2 font-semibold text-pink-700">Start Time</th>
                            <th className="text-left py-2 px-2 font-semibold text-pink-700">End Time</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedClass.sessions.map((s, i) => (
                            <tr key={i} className="border-b border-pink-100">
                              <td className="py-2 px-2 text-gray-800">{s.day}</td>
                              <td className="py-2 px-2 text-gray-800">{formatTime(s.startTime)}</td>
                              <td className="py-2 px-2 text-gray-800">{formatTime(s.endTime)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Inline section component for class-level quizzes view
function QuizzesSection({
  selectedClass,
  userEmail,
  getDeployedQuizzesForClass,
  getAllDeployedQuizzesForClass,
  getArchivedQuizzesForClass,
  getStudentAttempts,
  getTimeRemaining,
  canStudentTakeQuiz,
  onBack,
  onTakeQuiz,
}) {
  // Get all deployed quizzes (active and deactivated) for comprehensive categorization
  const allDeployed = (getAllDeployedQuizzesForClass?.(selectedClass.id) || [])
    .sort((a,b)=> new Date(b.deployedAt||0)-new Date(a.deployedAt||0));
  const archived = getArchivedQuizzesForClass?.(selectedClass.id) || [];
  
  // Debug logging for quiz loading
  console.log('QuizzesSection Debug:', {
    classId: selectedClass.id,
    className: selectedClass.name,
    allDeployed: allDeployed.length,
    archived: archived.length,
    allDeployedQuizzes: allDeployed.map(q => ({ name: q.name, activated: q.activated, deployedTo: q.deployedTo, ownerUid: q.ownerUid }))
  });
  
  // Categorize deployed quizzes
  let liveQuiz = null;
  const completedQuizzes = [];
  const deactivatedQuizzes = [];
  const seen = new Set();
  
  // Process all deployed quizzes (both active and deactivated)
  allDeployed.forEach(q => {
    if(seen.has(q.id)) return; 
    seen.add(q.id);
    
    const studentAttempts = getStudentAttempts?.(userEmail, q.id) || [];
    const hasAttempts = studentAttempts.length > 0;
    
    // Debug: Log attempt counting for this specific quiz
    if (studentAttempts.length > 0) {
      console.log('StudentHome: Quiz attempt debug:', {
        quizId: q.id,
        quizName: q.name,
        studentEmail: userEmail,
        attemptsCount: studentAttempts.length,
        attempts: studentAttempts.map(a => ({ 
          id: a.id, 
          timestamp: a.timestamp,
          score: a.score,
          studentEmail: a.studentEmail,
          quizId: a.quizId
        })),
        // Check for duplicates
        uniqueIds: [...new Set(studentAttempts.map(a => a.id))],
        duplicateCount: studentAttempts.length - [...new Set(studentAttempts.map(a => a.id))].length
      })
    }
    const isActivated = q.activated;
    const t = getTimeRemaining?.(q);
    const isExpired = t === 'expired' || !isActivated;

    if (!isExpired && isActivated && !liveQuiz) {
      // Active (time not passed yet) → show in Live, regardless of attempts
      liveQuiz = q;
    } else if (isExpired) {
      // Time passed or explicitly deactivated → move to Past
      if (hasAttempts) {
        // Compute highest-scoring attempt for summary
        const bestAttempt = studentAttempts.reduce((best, att) => {
          if (!best) return att;
          const a = Number(att.score) || 0;
          const b = Number(best.score) || 0;
          return a > b ? att : best;
        }, null);
        const sortedAtts = studentAttempts.slice().sort((a,b)=> new Date(b.timestamp)-new Date(a.timestamp));
        completedQuizzes.push({ quiz: q, attempts: sortedAtts, score: bestAttempt ? bestAttempt.score : sortedAtts[0]?.score, bestAttemptId: bestAttempt?.id, type: 'completed' });
      } else {
        deactivatedQuizzes.push({ quiz: q, attempts: [], score: null, type: 'deactivated' });
      }
    }
  });
  
  // Process archived quizzes
  archived.forEach(q => {
    if(seen.has(q.id)) return; 
    seen.add(q.id);
    const atts = (getStudentAttempts?.(userEmail, q.id) || []).slice().sort((a,b)=> new Date(b.timestamp)-new Date(a.timestamp));
    if (atts.length > 0) {
      const bestAttempt = atts.reduce((best, att) => {
        if (!best) return att;
        const a = Number(att.score) || 0;
        const b = Number(best.score) || 0;
        return a > b ? att : best;
      }, null);
      completedQuizzes.push({ quiz: q, attempts: atts, score: bestAttempt ? bestAttempt.score : atts[0]?.score, bestAttemptId: bestAttempt?.id, type: 'completed' });
    } else {
      deactivatedQuizzes.push({ quiz: q, attempts: [], score: null, type: 'deactivated' });
    }
  });
  
  // Combine for backward compatibility (keeping the existing "past" array)
  const past = [...completedQuizzes, ...deactivatedQuizzes];

  return (
    <div className="space-y-6">
      {/* Top controls */}
      <div className="flex items-center justify-between">
        <button onClick={onBack} className="text-sm text-pink-600 hover:text-pink-700 font-semibold">← Back</button>
        <h2 className="text-2xl font-extrabold text-pink-700">Quizzes</h2>
        <div />
      </div>
      {/* Live Quiz */}
      <section>
        <h3 className="text-sm font-semibold text-pink-600 mb-2">Live Quiz</h3>
        {liveQuiz ? (
          <div className={`w-full max-w-md rounded-2xl shadow-lg p-5 border bg-white border-pink-100`}>
            <div className={`text-lg font-bold mb-1 ${
              'text-pink-700'
            }`}>
              {liveQuiz.name}
            </div>
            {liveQuiz.description && (
              <div className={`text-sm mb-1 ${
                'text-gray-600'
              }`}>
                {liveQuiz.description}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 mb-1">
              {liveQuiz.deployedAt && (() => {
                const v = liveQuiz.deployedAt
                const d = typeof v?.toDate === 'function' ? v.toDate() : new Date(v)
                const safe = isNaN(d.getTime()) ? null : d
                return safe ? (
                  <span className="text-xs text-gray-500">{safe.toLocaleDateString()}</span>
                ) : null
              })()}
              {(() => {
                const r = getTimeRemaining?.(liveQuiz);
                return r && r !== 'expired' ? (
                  <span className="text-xs font-bold text-red-600">{r} remaining</span>
                ) : null;
              })()}
            </div>
            
            {liveQuiz && (
              <>
                <div className="flex flex-wrap gap-3 mb-2">
                  {typeof liveQuiz.maxAttempts === 'number' && (
                    <span className="text-xs text-pink-500 bg-pink-50 rounded-full px-2 py-0.5">Max Attempts: {liveQuiz.maxAttempts}</span>
                  )}
                  {typeof liveQuiz.maxAttempts === 'number' && (
                    <span className="text-xs font-bold text-red-600">
                      Remaining Attempts: {(() => {
                        const attempts = getStudentAttempts?.(userEmail, liveQuiz.id) || [];
                        return Math.max(0, liveQuiz.maxAttempts - attempts.length);
                      })()}
                    </span>
                  )}
                  {typeof liveQuiz.passingScore === 'number' && (
                    <span className="text-xs text-pink-500 bg-pink-50 rounded-full px-2 py-0.5 font-medium">Passing Score: {liveQuiz.passingScore}%</span>
                  )}
                </div>
                <div className="mt-4">
                  <button
                    onClick={() => onTakeQuiz?.(liveQuiz)}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-pink-600 to-pink-700 text-white font-semibold shadow hover:from-pink-700 hover:to-pink-800"
                  >
                    Take Quiz
                  </button>
                </div>
              </>
            )}
            
            {/* Removed deactivated notice for live area */}
          </div>
        ) : (
          <div className="text-sm text-gray-500">No live quiz available.</div>
        )}
      </section>
      {/* Past Quizzes */}
      <section>
        <h3 className="text-sm font-semibold text-pink-600 mb-2">Past Quizzes</h3>
        {past.length ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {past.map(({ quiz, attempts, score, type }) => {
              // Handle deactivated quizzes differently
              if (type === 'deactivated') {
                return (
                  <div 
                    key={quiz.id} 
                    className="relative bg-gray-50 rounded-2xl shadow-md p-5 border border-gray-200 flex flex-col gap-1 opacity-75"
                  >
                    <div className="text-md font-bold text-gray-600 mb-0.5">{quiz.name}</div>
                    {quiz.description && <div className="text-sm text-gray-500 mb-0.5">{quiz.description}</div>}
                    <div className="text-xs text-gray-400 mb-0.5">
                      {(() => {
                        const v = quiz.deployedAt
                        const d = typeof v?.toDate === 'function' ? v.toDate() : new Date(v)
                        const safe = isNaN(d.getTime()) ? null : d
                        return <>Quiz Closed: {safe ? safe.toLocaleString(undefined, { hour12: true }) : '--'}</>
                      })()}
                    </div>
                    <div className="flex flex-wrap gap-2 mb-2">
                      <span className="text-xs text-gray-500 bg-gray-100 rounded-full px-2 py-0.5 font-medium">Not Taken</span>
                      <span className="text-xs text-red-500 bg-red-50 rounded-full px-2 py-0.5 font-medium">Closed</span>
                      {quiz.type && (
                        <span className="text-xs text-gray-500 bg-gray-100 rounded-full px-2 py-0.5 font-medium">Type: {String(quiz.type).toUpperCase()}</span>
                      )}
                      {typeof quiz.points === 'number' && (
                        <span className="text-xs text-gray-500 bg-gray-100 rounded-full px-2 py-0.5 font-medium">Points: {quiz.points}</span>
                      )}
                    </div>
                    <div className="absolute bottom-4 right-4">
                      <div className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold bg-gray-200 text-gray-500">
                        --
                      </div>
                    </div>
                    <div className="absolute top-3 right-3">
                      <div className="text-xs text-gray-400 bg-gray-100 rounded-full px-2 py-1 font-medium">
                        Unavailable
                      </div>
                    </div>
                  </div>
                );
              }
              
              // Handle completed-deactivated quizzes (taken but then deactivated)
              if (type === 'completed-deactivated') {
                let badgeColor = 'bg-gray-200 text-gray-700';
                if (typeof score === 'number' && typeof quiz.passingScore === 'number') {
                  if (score >= quiz.passingScore) badgeColor = 'bg-green-100 text-green-700';
                  else if (score >= 30) badgeColor = 'bg-yellow-100 text-yellow-700';
                  else badgeColor = 'bg-red-100 text-red-700';
                } else if (typeof score === 'number') {
                  if (score >= 85) badgeColor = 'bg-green-100 text-green-700';
                  else if (score >= 70) badgeColor = 'bg-yellow-100 text-yellow-700';
                  else badgeColor = 'bg-red-100 text-red-700';
                }
                const lastAttempt = attempts && attempts.length ? attempts[0] : null;
                
                return (
                  <div 
                    key={quiz.id} 
                    className="relative bg-gray-50 rounded-2xl shadow-md p-5 border border-gray-200 flex flex-col gap-1 opacity-85 cursor-pointer hover:border-gray-300"
                    onClick={() => onTakeQuiz({ ...quiz, showPastResults: true })}
                  >
                    <div className="text-md font-bold text-gray-600 mb-0.5">{quiz.name}</div>
                    {quiz.description && <div className="text-sm text-gray-500 mb-0.5">{quiz.description}</div>}
                    {lastAttempt && (
                        <div className="text-xs text-gray-400 mb-0.5">Date Submitted: {lastAttempt.timestamp ? new Date(lastAttempt.timestamp).toLocaleString(undefined, { hour12: true }) : '--'}</div>
                    )}
                    <div className="flex flex-wrap gap-2 mb-2">
                      <span className="text-xs text-gray-500 bg-gray-100 rounded-full px-2 py-0.5 font-medium">Attempts Used: {attempts?.length || 0}</span>
                      <span className="text-xs text-pink-600 bg-pink-50 rounded-full px-2 py-0.5 font-medium">View Results</span>
                      {typeof quiz.passingScore === 'number' && (
                        <span className="text-xs text-gray-500 bg-gray-100 rounded-full px-2 py-0.5 font-medium">Passing Score: {quiz.passingScore}%</span>
                      )}
                    </div>
                    <div className="absolute bottom-4 right-4">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold ${badgeColor}`}>
                        {typeof score === 'number' ? Math.round(score) : '--'}
                      </div>
                    </div>
                    <div className="absolute top-3 right-3">
                      <div className="text-xs text-gray-400 bg-gray-100 rounded-full px-2 py-1 font-medium">
                        View Results
                      </div>
                    </div>
                  </div>
                );
              }
              
              // Handle completed quizzes (existing logic)
              let badgeColor = 'bg-gray-200 text-gray-700';
              if (typeof score === 'number' && typeof quiz.passingScore === 'number') {
                if (score >= quiz.passingScore) badgeColor = 'bg-green-100 text-green-700';
                else if (score >= 30) badgeColor = 'bg-yellow-100 text-yellow-700';
                else badgeColor = 'bg-red-100 text-red-700';
              } else if (typeof score === 'number') {
                if (score >= 85) badgeColor = 'bg-green-100 text-green-700';
                else if (score >= 70) badgeColor = 'bg-yellow-100 text-yellow-700';
                else badgeColor = 'bg-red-100 text-red-700';
              }
              const lastAttempt = attempts && attempts.length ? attempts[0] : null;
              return (
                <div 
                  key={quiz.id} 
                  className="relative bg-white rounded-2xl shadow-md p-5 border border-pink-100 hover:shadow-lg transition-all flex flex-col gap-1 cursor-pointer hover:border-pink-300"
                  onClick={() => onTakeQuiz({ ...quiz, showPastResults: true })}
                >
                  <div className="text-md font-bold text-pink-700 mb-0.5">{quiz.name}</div>
                  {quiz.description && <div className="text-sm text-gray-600 mb-0.5">{quiz.description}</div>}
                  {lastAttempt && (
                      <div className="text-xs text-gray-400 mb-0.5">Date Submitted: {lastAttempt.timestamp ? new Date(lastAttempt.timestamp).toLocaleString(undefined, { hour12: true }) : '--'}</div>
                  )}
                  <div className="flex flex-wrap gap-2 mb-2">
                    <span className="text-xs text-pink-500 bg-pink-50 rounded-full px-2 py-0.5 font-medium">Attempts Used: {attempts?.length || 0}</span>
                    {typeof quiz.passingScore === 'number' && (
                      <span className="text-xs text-pink-500 bg-pink-50 rounded-full px-2 py-0.5 font-medium">Passing Score: {quiz.passingScore}%</span>
                    )}
                  </div>
                  <div className="absolute bottom-4 right-4">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold ${badgeColor}`}>
                      {typeof score === 'number' ? Math.round(score) : '--'}
                    </div>
                  </div>
                  <div className="absolute top-3 right-3">
                    <div className="text-xs text-pink-400 bg-pink-50 rounded-full px-2 py-1 font-medium">
                      View Results
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-sm text-gray-500">No past quizzes yet.</div>
        )}
      </section>
    </div>
  );
}

// Attendance section component
function AttendanceSection({ classData, studentEmail, attendanceRecords, sessionReports = [] }) {
  const { getStudentClassPoints, isClassActive, getActiveSession } = useClassData();
  const [previousPoints, setPreviousPoints] = useState(0);
  const [pointsAnimation, setPointsAnimation] = useState(false);
  const [newSessionAnimation, setNewSessionAnimation] = useState(null);
  const [previousRowCount, setPreviousRowCount] = useState(0);
  
  // Always use teacher's session data for attendance rows
  const rows = [];
  const classId = classData?.id;
  const isLiveSession = isClassActive(classId);
  const activeSession = getActiveSession(classId);
  const student = classData?.students?.find(s => s.email === studentEmail);
  // 1. Add all finalized session reports (ended sessions)
  if (Array.isArray(sessionReports) && sessionReports.length > 0 && student) {
    sessionReports.forEach(report => {
      // Use teacher's startedAt and endedAt for session times
      const sessionStart = report.startedAt ? new Date(report.startedAt) : null;
      const sessionEnd = report.endedAt ? new Date(report.endedAt) : null;
      const studentSnap = (report.students || []).find(s => s.id === student.id);
      if (sessionStart && studentSnap) {
        rows.push({
          source: 'report',
          date: sessionStart,
          status: studentSnap.status || 'absent',
          timeIn: studentSnap.checkInTime ? new Date(studentSnap.checkInTime) : '—',
          timeOut: sessionEnd ? sessionEnd : '—',
          points: typeof studentSnap.points === 'number' ? studentSnap.points : 0,
          isLive: false,
          timestamp: sessionStart
        });
      }
    });
  }
  // 2. If there is a live session, add it (if not already in reports)
  if (isLiveSession && activeSession && student) {
    const sessionStart = activeSession.startTime ? new Date(activeSession.startTime) : null;
    // Find attendance record for this session
    const todayKey = `${classId}-${sessionStart ? sessionStart.toISOString().slice(0,10) : ''}`;
    const record = attendanceRecords?.[todayKey];
    const entry = record?.[student.id];
    if (sessionStart && entry) {
      // Only add if not already in rows (avoid duplicate for same session)
      const alreadyExists = rows.some(r => r.timestamp && r.timestamp.getTime() === sessionStart.getTime());
      if (!alreadyExists) {
        // Use checkInTime from entry, or fallback to timeIn field if available
        let studentCheckInTime = '—';
        if (entry.checkInTime) {
          studentCheckInTime = new Date(entry.checkInTime);
        } else if (entry.timeIn && entry.timeIn !== '—') {
          // Try to construct from timeIn if it's a time string
          const today = new Date();
          const timeStr = entry.timeIn;
          // Parse time like "6:32 PM" and combine with today's date
          try {
            const timeParts = timeStr.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
            if (timeParts) {
              let hours = parseInt(timeParts[1]);
              const minutes = parseInt(timeParts[2]);
              const ampm = timeParts[3].toUpperCase();
              if (ampm === 'PM' && hours !== 12) hours += 12;
              if (ampm === 'AM' && hours === 12) hours = 0;
              const checkInDate = new Date(today.getFullYear(), today.getMonth(), today.getDate(), hours, minutes);
              studentCheckInTime = checkInDate;
            }
          } catch (e) {
            console.warn('Failed to parse timeIn:', timeStr);
          }
        }
        
        // Only show timeIn if status is not absent
        const status = (entry.status || 'absent').toString().toLowerCase();
        rows.push({
          source: 'attendance',
          date: sessionStart,
          status: entry.status || 'absent',
          timeIn: status !== 'absent' ? studentCheckInTime : '—',
          timeOut: '—',
          points: typeof entry.points === 'number' ? entry.points : 0,
          isLive: true,
          sessionId: entry.sessionId,
          timestamp: sessionStart
        });
      }
    }
  }
  // Sort by session start descending
  rows.sort((a, b) => b.timestamp - a.timestamp);

  const classPoints = classId && studentEmail ? (getStudentClassPoints?.(studentEmail, classId) || 0) : 0;

  // Animate points change
  useEffect(() => {
    if (previousPoints !== classPoints && previousPoints > 0) {
      setPointsAnimation(true);
      const timer = setTimeout(() => setPointsAnimation(false), 1500);
      return () => clearTimeout(timer);
    }
    setPreviousPoints(classPoints);
  }, [classPoints, previousPoints]);

  // Animate new session rows
  useEffect(() => {
    if (rows.length > previousRowCount && previousRowCount > 0) {
      const newRow = rows[0]; // Most recent row (sorted by date desc)
      setNewSessionAnimation(newRow.timestamp || Date.now());
      const timer = setTimeout(() => setNewSessionAnimation(null), 2000);
      return () => clearTimeout(timer);
    }
    setPreviousRowCount(rows.length);
  }, [rows.length, previousRowCount, rows]);

  return (
    <div className="mt-6">
      <div className="bg-white rounded-2xl shadow-lg border border-pink-100 p-4 md:p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-lg font-bold text-pink-700">Attendance</h3>
          <div className={`text-xs px-3 py-1 rounded-full border border-pink-200 font-semibold bg-pink-50 text-pink-700`}>
            <span>Total Points: {classPoints}</span>
          </div>
        </div>
        {rows.length === 0 ? (
          <div className="text-sm text-gray-500">No attendance records yet.</div>
        ) : (
          <>
            {/* Unified Two-Row Table View for All Screens */}
            <div className="max-h-96 overflow-y-auto shadow-inner rounded-lg">
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm border-separate border-spacing-0">
                  <thead className="sticky top-0 z-10 shadow-sm">
                    <tr className="border-b-2 border-pink-200 bg-pink-50">
                      <th className="text-left py-3 px-3 font-bold text-pink-700 text-sm">Session Date</th>
                      <th className="text-right py-3 px-3 font-bold text-pink-700 text-sm">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, idx) => {
                      let badgeClass = 'bg-gray-100 text-gray-700';
                      const status = String(r.status).toLowerCase();
                      if (status === 'present' || status === 'present / on time' || status === 'on time') {
                        badgeClass = 'bg-green-100 text-green-700';
                      } else if (status === 'late' || status === 'present / late') {
                        badgeClass = 'bg-yellow-100 text-yellow-700';
                      } else if (status === 'absent') {
                        badgeClass = 'bg-red-100 text-red-700';
                      }
                      const formatDateTime = (d) => {
                        if (!d || d === '—') return '—';
                        const date = new Date(d);
                        return date.toLocaleString(undefined, { month: '2-digit', day: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
                      };
                      const formatTime = (d) => {
                        if (!d || d === '—') return '—';
                        const date = new Date(d);
                        return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hour12: true });
                      };
                      const statusLabel = r.status === 'present' ? 'Present / On Time' :
                        r.status === 'late' ? 'Present / Late' :
                        r.status === 'present / on time' ? 'Present / On Time' :
                        r.status === 'present / late' ? 'Present / Late' :
                        String(r.status).charAt(0).toUpperCase() + String(r.status).slice(1);
                      return (
                        <React.Fragment key={`${r.timestamp}-${r.sessionId || idx}`}>
                          {/* Row 1: Session Date | Status */}
                          <tr className={`transition-all duration-300 ${
                            r.isLive ? 'bg-green-50 border-l-4 border-l-green-400' : idx % 2 === 0 ? 'bg-white' : 'bg-pink-100'
                          }`}>
                            <td className="py-2.5 px-3 text-gray-900 font-bold text-sm align-middle">
                              {formatDateTime(r.date)}
                            </td>
                            <td className="py-2.5 px-3 text-right align-middle">
                              <span className={`inline-flex px-3 py-1 rounded-full text-[10px] sm:text-xs font-semibold whitespace-nowrap ${badgeClass}`}>
                                {statusLabel}
                              </span>
                            </td>
                          </tr>
                          {/* Row 2: Time In | Session Ended | Points */}
                          <tr className={`border-b-2 border-pink-200 transition-all duration-300 ${
                            r.isLive ? 'bg-green-50 border-l-4 border-l-green-400' : idx % 2 === 0 ? 'bg-white' : 'bg-pink-100'
                          }`}>
                            <td colSpan="2" className="py-2 px-3 pb-3">
                              <div className="flex justify-between items-center gap-4 text-gray-600">
                                <div className="flex-1 min-w-0">
                                  <span className="text-gray-500 text-[10px] uppercase tracking-wide block mb-1">Time In</span>
                                  <span className="font-medium text-xs sm:text-sm text-gray-700 truncate block">{formatTime(r.timeIn)}</span>
                                </div>
                                <div className="flex-1 min-w-0 text-center">
                                  <span className="text-gray-500 text-[10px] uppercase tracking-wide block mb-1">Session Ended</span>
                                  <span className="font-medium text-xs sm:text-sm text-gray-700 truncate block">{formatTime(r.timeOut)}</span>
                                </div>
                                <div className="flex-shrink-0 text-right min-w-[60px]">
                                  <span className="text-gray-500 text-[10px] uppercase tracking-wide block mb-1">Points</span>
                                  <span className={`font-extrabold text-base sm:text-lg ${
                                    r.isLive && typeof r.points === 'number' && r.points > 0 
                                      ? 'text-green-600 animate-pulse' 
                                      : 'text-pink-700'
                                  }`}>
                                    {typeof r.points === 'number' ? r.points : '—'}
                                  </span>
                                </div>
                              </div>
                            </td>
                          </tr>
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
function LeaderboardSection({ selectedClass, userEmail, onBack }) {
  const { getClassLeaderboard } = useClassData();
  const entries = selectedClass?.id ? (getClassLeaderboard?.(selectedClass.id) || []) : [];

  // Helpers
  const displayName = (s) => s?.firstName ? `${s.firstName} ${s.lastName || ''}`.trim() : (s?.name || s?.email || 'Student');
  
  // Display name with middle initial for table (FirstName MiddleInitial LastName)
  const displayNameWithMiddleInitial = (s) => {
    // Try structured fields with underscores
    if (s?.first_name && s?.last_name) {
      const parts = [s.first_name];
      if (s.middle_name) {
        parts.push(s.middle_name.charAt(0).toUpperCase() + '.');
      }
      parts.push(s.last_name);
      return parts.join(' ');
    }
    // Try camelCase
    if (s?.firstName && s?.lastName) {
      const parts = [s.firstName];
      if (s.middleName) {
        parts.push(s.middleName.charAt(0).toUpperCase() + '.');
      }
      parts.push(s.lastName);
      return parts.join(' ');
    }
    // Fallback to full name
    return s?.name || s?.email || 'Student';
  };
  
  // Format: First line = "FirstName SecondName MiddleInitial.", Second line = "LastName"
  const getFirstLine = (s) => {
    // Try structured fields with underscores (from database)
    if (s?.first_name) {
      const parts = [s.first_name];
      if (s.second_name) parts.push(s.second_name);
      if (s.middle_name) {
        // Get only the first character of middle name
        parts.push(s.middle_name.charAt(0).toUpperCase() + '.');
      }
      return parts.join(' ');
    }
    // Try camelCase fields
    if (s?.firstName) {
      const parts = [s.firstName];
      if (s.secondName) parts.push(s.secondName);
      if (s.middleName) {
        parts.push(s.middleName.charAt(0).toUpperCase() + '.');
      }
      return parts.join(' ');
    }
    // Fallback: parse from full name
    const fullName = s?.name || s?.email || 'Student';
    const nameParts = fullName.split(' ').filter(Boolean);
    if (nameParts.length === 1) return nameParts[0];
    if (nameParts.length === 2) return nameParts[0]; // Just first name
    // If 3+ parts: FirstName + MiddleInitial
    return nameParts[0] + ' ' + nameParts[1].charAt(0).toUpperCase() + '.';
  };
  
  const getLastLine = (s) => {
    // Try structured fields with underscores
    if (s?.last_name) return s.last_name;
    // Try camelCase
    if (s?.lastName) return s.lastName;
    // Fallback: parse from full name (last word)
    const fullName = s?.name || s?.email || '';
    const nameParts = fullName.split(' ').filter(Boolean);
    return nameParts.length > 1 ? nameParts[nameParts.length - 1] : '';
  };
  
  const strandOf = (s) => s?.strand || s?.track || s?.section || '';

  // Positions
  const totalStudents = entries.length;
  const currentIndex = entries.findIndex(e => e.email === userEmail);
  const currentRank = currentIndex >= 0 ? currentIndex + 1 : null;
  const currentPoints = currentIndex >= 0 ? (entries[currentIndex].totalPoints || 0) : 0;

  const podium = entries.slice(0, 3);
  const rest = entries.slice(3);

  return (
    <div className="space-y-5 sm:space-y-6 animate-fadeIn overflow-x-hidden">
      <div className="flex items-center justify-between">
        <button onClick={onBack} className="text-sm text-pink-600 hover:text-pink-700 font-semibold">← Back</button>
        <h2 className="text-2xl font-extrabold text-pink-700">Leaderboard</h2>
        <div />
      </div>

      {entries.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-lg p-10 text-center text-gray-500">No leaderboard data yet.</div>
      ) : (
        <div className="space-y-5 sm:space-y-6 max-w-5xl mx-auto overflow-x-hidden">
          {/* Podium */}
          <div className="py-6 sm:py-8">
            <div className="flex flex-nowrap items-end justify-center gap-4 md:gap-8">
              {/* 2nd */}
              {podium[1] && (
                <div className="flex flex-col items-center gap-1.5 sm:gap-2 translate-y-2 sm:translate-y-3">
                  <div className="relative w-16 h-16 xs:w-18 xs:h-18 sm:w-24 sm:h-24 rounded-full ring-4 ring-gray-300 bg-gradient-to-br from-pink-50 to-white flex items-center justify-center text-pink-700 font-semibold shadow-lg" style={{ filter: 'drop-shadow(0 4px 6px rgba(0, 0, 0, 0.1))' }}>
                    <svg className="w-6 h-6 sm:w-8 sm:h-8" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                    </svg>
                    <div className="absolute -top-2 -right-2 w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-gray-100 text-gray-700 text-[10px] sm:text-xs font-semibold flex items-center justify-center shadow">#2</div>
                  </div>
                  <div className="text-center max-w-[100px] sm:max-w-[120px]">
                    <div className="text-[9px] sm:text-[10px] font-semibold text-pink-700 break-words overflow-wrap-anywhere leading-tight">{formatLeaderboardName(podium[1])}</div>
                  </div>
                  <div className="text-[10px] sm:text-xs text-gray-600">{podium[1].totalPoints || 0} pts</div>
                </div>
              )}
              {/* 1st */}
              {podium[0] && (
                <div className="flex flex-col items-center gap-1.5 sm:gap-2">
                  <div className="relative w-20 h-20 sm:w-28 sm:h-28 rounded-full ring-4 ring-yellow-400 bg-gradient-to-br from-pink-50 to-white flex items-center justify-center text-pink-700 font-bold shadow-lg" style={{ filter: 'drop-shadow(0 6px 8px rgba(0, 0, 0, 0.15))' }}>
                    <svg className="w-8 h-8 sm:w-10 sm:h-10" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                    </svg>
                    <div className="absolute -top-2.5 -right-2.5 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-yellow-200 text-yellow-800 text-base sm:text-lg leading-none flex items-center justify-center shadow">🎓</div>
                    <div className="absolute -top-2 -left-2 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-yellow-100 text-yellow-700 text-[11px] sm:text-xs font-bold flex items-center justify-center shadow">#1</div>
                  </div>
                  <div className="text-center max-w-[120px] sm:max-w-[140px]">
                    <div className="text-[10px] sm:text-xs font-bold text-gray-800 break-words overflow-wrap-anywhere leading-tight">{formatLeaderboardName(podium[0])}</div>
                  </div>
                  <div className="text-[10px] sm:text-xs text-gray-600 font-semibold">{podium[0].totalPoints || 0} points</div>
                </div>
              )}
              {/* 3rd */}
              {podium[2] && (
                <div className="flex flex-col items-center gap-1.5 sm:gap-2 translate-y-3 sm:translate-y-4">
                  <div className="relative w-16 h-16 xs:w-18 xs:h-18 sm:w-24 sm:h-24 rounded-full ring-4 ring-orange-300 bg-gradient-to-br from-pink-50 to-white flex items-center justify-center text-pink-700 font-semibold shadow-lg" style={{ filter: 'drop-shadow(0 4px 6px rgba(0, 0, 0, 0.1))' }}>
                    <svg className="w-6 h-6 sm:w-8 sm:h-8" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                    </svg>
                    <div className="absolute -top-2 -right-2 w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-orange-100 text-orange-700 text-[10px] sm:text-xs font-semibold flex items-center justify-center shadow">#3</div>
                  </div>
                  <div className="text-center max-w-[100px] sm:max-w-[120px]">
                    <div className="text-[9px] sm:text-[10px] font-semibold text-pink-700 break-words overflow-wrap-anywhere leading-tight">{formatLeaderboardName(podium[2])}</div>
                  </div>
                  <div className="text-[10px] sm:text-xs text-gray-600">{podium[2].totalPoints || 0} pts</div>
                </div>
              )}
            </div>
          </div>

          {/* Leaderboard list */}
          <div className="bg-white rounded-2xl shadow-lg p-3 sm:p-6 overflow-x-hidden">
            {rest.length === 0 ? (
              <div className="text-center text-gray-500 py-6">No more ranks to show.</div>
            ) : (
              <div className="max-h-80 overflow-y-auto">
                <table className="w-full text-xs sm:text-sm">
                  <thead className="sticky top-0 bg-white">
                    <tr className="text-left border-b border-pink-100">
                      <th className="py-2 px-1 sm:px-2 text-pink-700 font-semibold text-xs sm:text-sm">Rank</th>
                      <th className="py-2 px-1 sm:px-2 text-pink-700 font-semibold text-xs sm:text-sm">Student</th>
                      <th className="py-2 px-1 sm:px-2 text-pink-700 font-semibold text-right text-xs sm:text-sm">Points</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rest.map((s, idx) => {
                      const rank = idx + 4;
                      const isCurrent = s.email === userEmail;
                      return (
                        <tr key={s.id || s.email || rank} className={`border-b border-pink-50 ${isCurrent ? 'bg-pink-50/70' : ''}`}>
                          <td className="py-3 px-1 sm:px-2 text-pink-600 font-bold whitespace-nowrap text-sm sm:text-base">#{rank}</td>
                          <td className="py-3 px-1 sm:px-2 min-w-0 flex-1">
                            <div className="flex items-center gap-2 sm:gap-3">
                              <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-pink-100 text-pink-700 flex items-center justify-center shadow-sm flex-shrink-0">
                                <svg className="w-3 h-3 sm:w-4 sm:h-4" fill="currentColor" viewBox="0 0 20 20">
                                  <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                                </svg>
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="font-bold text-gray-800 leading-tight text-xs sm:text-sm break-words overflow-wrap-anywhere">{formatLeaderboardName(s)}</div>
                                {isCurrent && <div className="text-[9px] sm:text-[10px] text-pink-600">You</div>}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-1 sm:px-2 text-right text-pink-600 font-bold whitespace-nowrap text-xs sm:text-sm flex-shrink-0">{s.totalPoints || 0} pts</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Your ranking summary */}
          {currentRank && (
            <div className="rounded-2xl p-4 sm:p-6 bg-pink-50 text-pink-700 shadow-xl border-[3px] border-pink-400">
              <div className="flex flex-row items-center justify-between gap-3">
                <div className="flex flex-col justify-center items-start min-w-0 flex-1">
                  <div className="flex flex-row items-center gap-4">
                    <div className="flex flex-col items-center justify-center">
                      <div className="text-4xl sm:text-5xl md:text-6xl font-black text-pink-600">#{currentRank}</div>
                      <div className="italic text-pink-500 mt-0 text-xs sm:text-sm" style={{ fontVariant: 'normal', textTransform: 'capitalize' }}>Your Ranking</div>
                    </div>
                    <div className="text-lg sm:text-2xl md:text-3xl font-semibold text-pink-600 text-center self-center">out of {totalStudents} students</div>
                  </div>
                </div>
                <div className="px-3 py-1.5 rounded-full bg-pink-500 text-white text-xs sm:text-sm font-semibold shadow whitespace-nowrap flex-shrink-0">
                  {currentPoints} points
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Badges section component
function BadgesSection({ selectedClass, userEmail, onBack }) {
  // Assumptions for data shape (teacher-managed):
  // selectedClass.badges: [{ id,title,subtitle,points,category,active|isActive|status, earnedByEmails, recentlyEarnedEmails }]
  // selectedClass.goals: [{ id,title,description,points?,active|isActive|status }]
  // We keep student UI read-only and recompute on every render from selectedClass (real-time via context updates).
  const { attendanceRecords, getSessionReports, getStudentClassPoints, redeemGoal, getGoalRedemptions, markBadgeAsEarned, getEarnedBadges, markBadgeAsRedeemed } = useClassData();
  const { getAllDeployedQuizzesForClass, getArchivedQuizzesForClass, getStudentAttempts } = useQuiz();
 
  // Predefined badges do NOT have points; only custom badges have point requirements
  const defaultBadges = [
    { id: 'early-bird', title: 'Early Bird', subtitle: 'Morning Star Badge', category: 'Attendance & Participation', earnedByEmails: [], active: true },
    { id: 'perfect-attendance', title: 'Perfect Attendance', subtitle: 'Calendar Streak Badge', category: 'Attendance & Participation', earnedByEmails: [], active: false },
    { id: 'quiz-master', title: 'Quiz Master', subtitle: 'Golden Brain Badge', category: 'Academic Performance', earnedByEmails: [], active: true },
    { id: 'essay-pro', title: 'Essay Pro', subtitle: 'Swift & Solid Badge', category: 'Academic Performance', earnedByEmails: [], active: false },
    { id: 'fast-thinker', title: 'Fast Thinker', subtitle: 'Lightning Mind Badge', category: 'Academic Performance', earnedByEmails: [], active: false },
  ];
 
  const teacherBadges = Array.isArray(selectedClass?.badges) ? selectedClass.badges : defaultBadges;
  const teacherGoals = Array.isArray(selectedClass?.goals) ? selectedClass.goals : [];
  
  // Debug: Log when badges change
  useEffect(() => {
    console.log('Student portal badges updated:', teacherBadges);
  }, [teacherBadges]);
 
  const normalizeActive = (obj) => (obj?.active === true || obj?.isActive === true || obj?.enabled === true || obj?.status === 'active');
 
  // Normalize goals from teacher portal
  const goals = teacherGoals.map(g => {
    let badgesNeeded = typeof g.badgesNeeded === 'number' ? g.badgesNeeded : undefined;
    if (!Number.isFinite(badgesNeeded)) {
      const m = /earn\s+(\d+)\s+badges?/i.exec(g.description || g.subtitle || '');
      if (m && m[1]) badgesNeeded = parseInt(m[1], 10);
    }
    if (!Number.isFinite(badgesNeeded) || badgesNeeded <= 0) badgesNeeded = 1;
    return {
      id: g.id || g.key || `${g.title || g.name}-${badgesNeeded}`,
      title: g.title || g.name || 'Goal',
      description: g.description || g.subtitle || '',
      active: normalizeActive(g),
      badgesNeeded,
      statusLabel: normalizeActive(g) ? 'Goal Active' : 'Inactive',
    };
  });
 
  // Utility: aggregate attempts for this class
  const allClassQuizIds = (() => {
    const deployed = getAllDeployedQuizzesForClass?.(selectedClass.id) || [];
    const archived = getArchivedQuizzesForClass?.(selectedClass.id) || [];
    return [...deployed, ...archived].map(q => q.id);
  })();
  const rawAttempts = getStudentAttempts?.(userEmail) || [];
  // Include attempts that either belong to this class (by classId) OR match a quiz deployed/archived in this class.
  const classAttempts = rawAttempts.filter(a => {
    if (!a) return false;
    const cid = a.classId || a.classID || a.class || a.class_id;
    const matchesClass = cid && String(cid) === String(selectedClass.id);
    const matchesQuizList = a.quizId && allClassQuizIds.includes(a.quizId);
    return matchesClass || matchesQuizList;
  });
  const attemptsByQuiz = classAttempts.reduce((m, a, i) => {
    if (!a) return m;
    // Use a stable key when possible; fall back to index-based key if quizId is missing
    const key = a.quizId || a.quizID || a.quiz || a.title || `unknown-${i}`;
    const arr = m.get(key) || [];
    arr.push(a);
    m.set(key, arr);
    return m;
  }, new Map());
 
  // Utility: attendance rows for this class/student (from reports only)
  const sessionReports = getSessionReports?.(selectedClass.id) || [];
  const student = selectedClass?.students?.find(s => s.email === userEmail);
  const attendanceRows = Array.isArray(sessionReports) && student ? sessionReports.map(r => {
    const snap = (r.students || []).find(s => s.id === student.id);
    return { startedAt: r.startedAt ? new Date(r.startedAt) : null, status: (snap?.status || '').toString().toLowerCase(), checkInTime: snap?.checkInTime ? new Date(snap.checkInTime) : null };
  }).filter(x => x.startedAt) : [];
 
  // Auto-award rules for predefined badges
  function computePredefinedEarned(badgeId) {
    switch (badgeId) {
      case 'early-bird': {
        // Earned if student was on time (not late) in at least one session
        return attendanceRows.some(r => {
          const status = r.status.toLowerCase();
          return status === 'present' || 
                 status === 'present / on time' || 
                 status === 'on time' || 
                 (status.includes('present') && !status.includes('late'));
        });
      }
      case 'perfect-attendance': {
        // Attend 5 sessions in a week (last 7 days)
        const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const lastWeek = attendanceRows.filter(r => r.startedAt >= weekAgo && r.status !== 'absent');
        return lastWeek.length >= 5;
      }
      case 'quiz-master': {
        for (const [quizId, atts] of attemptsByQuiz.entries()) {
          const sorted = atts.slice().sort((a,b)=> new Date(a.timestamp)-new Date(b.timestamp));
          const first = sorted[0];
          if (first && typeof first.score === 'number' && Math.round(first.score) >= 100) return true;
        }
        return false;
      }
      case 'quillbot': {
        for (const [quizId, atts] of attemptsByQuiz.entries()) {
          const sorted = atts.slice().sort((a,b)=> new Date(a.timestamp)-new Date(b.timestamp));
          const first = sorted[0];
          if (first && typeof first.score === 'number' && first.score >= 95) return true;
        }
        return false;
      }
      case 'speed-demon': {
        let count = 0; // quizzes with >=80
        for (const [quizId, atts] of attemptsByQuiz.entries()) {
          if (atts.some(a => typeof a.score === 'number' && a.score >= 80)) count++;
        }
        return count >= 20;
      }
      case 'team-player': {
        // attempted 30+ distinct quizzes
        return attemptsByQuiz.size >= 30;
      }
      case 'innovator': {
        let count = 0;
        for (const [quizId, atts] of attemptsByQuiz.entries()) {
          if (atts.some(a => typeof a.score === 'number' && a.score >= 90)) count++;
        }
        return count >= 15;
      }
      case 'bookworm': {
        let count = 0;
        for (const [quizId, atts] of attemptsByQuiz.entries()) {
          if (atts.some(a => typeof a.score === 'number' && a.score >= 70)) count++;
        }
        return count >= 25;
      }
      case 'focused': {
        let count = 0;
        for (const [quizId, atts] of attemptsByQuiz.entries()) {
          const sorted = atts.slice().sort((a,b)=> new Date(a.timestamp)-new Date(b.timestamp));
          const first = sorted[0];
          if (first && typeof first.score === 'number' && first.score >= 85) count++;
        }
        return count >= 10;
      }
      case 'rising-star': {
        let improvements = 0;
        for (const [quizId, atts] of attemptsByQuiz.entries()) {
          if (atts.length < 2) continue;
          const sorted = atts.slice().sort((a,b)=> new Date(a.timestamp)-new Date(b.timestamp));
          const first = sorted[0];
          const best = Math.max(...sorted.map(a => typeof a.score === 'number' ? a.score : 0));
          if (typeof first?.score === 'number' && best - first.score >= 20) improvements++;
        }
        return improvements >= 5;
      }
      case 'streak-master': {
        // 8+ quiz completions in a row (any score)
        const sortedAll = classAttempts.slice().sort((a,b)=> new Date(a.timestamp)-new Date(b.timestamp));
        let streak = 0;
        for (const att of sortedAll) {
          if (typeof att.score === 'number') streak++; else streak = 0;
          if (streak >= 8) return true;
        }
        return false;
      }
      case 'consistency-king': {
        let count = 0;
        for (const [quizId, atts] of attemptsByQuiz.entries()) {
          if (atts.some(a => typeof a.score === 'number' && a.score >= 75)) count++;
        }
        return count >= 20;
      }
      default:
        return false;
    }
  }
 
  // Normalize badges
  const items = teacherBadges.map(b => ({
    id: b.id || b.key || `${b.title || b.name}-${b.points || 0}`,
    title: b.title || b.name || 'Badge',
    subtitle: b.subtitle || b.description || '',
    description: b.description || b.subtitle || '',
    points: typeof b.points === 'number' ? b.points : (b.rewardPoints || 0),
    category: b.category || b.type || 'General',
    active: normalizeActive(b),
    // Teacher-marked earned as a baseline
    earned: Array.isArray(b.earnedByEmails) ? b.earnedByEmails.includes(userEmail) : (b.earned?.[userEmail] === true || b.earned === true),
    recent: Array.isArray(b.recentlyEarnedEmails) ? b.recentlyEarnedEmails.includes(userEmail) : false,
  }));
 
  // Auto-award overlay: predefined conditions and custom points threshold
  const totalClassPoints = typeof getStudentClassPoints === 'function' ? (getStudentClassPoints(userEmail, selectedClass.id) || 0) : 0;
  
  // Get earned badges from Firestore
  const earnedBadgesFromFirestore = typeof getEarnedBadges === 'function' ? getEarnedBadges(selectedClass.id, userEmail) : []
  const earnedBadgeMap = earnedBadgesFromFirestore.reduce((acc, eb) => {
    acc[eb.badgeId] = eb
    return acc
  }, {})
  
  // Debug: Log earned badges data
  console.log('Earned badges debug:', {
    selectedClassId: selectedClass.id,
    userEmail,
    earnedBadgesFromFirestore,
    earnedBadgeMap,
    selectedClassEarnedBadges: selectedClass?.earnedBadges
  });

  const itemsWithAuto = items.map(it => {
    // Check if badge is in Firestore earned badges (server-side evaluation only)
    const earnedInFirestore = !!earnedBadgeMap[it.id]
    
    // Debug: Log badge earning status
    console.log(`Badge ${it.id} (${it.title}):`, {
      earned: it.earned,
      earnedInFirestore,
      earnedBadgeData: earnedBadgeMap[it.id]
    });
    
    // Only rely on server-side evaluation (Firestore earnedBadges)
    // Badge evaluation happens in ClassDataContext when session ends
    const isEarned = earnedInFirestore;
    const isRedeemed = earnedBadgeMap[it.id]?.redeemed === true;
    
    return { 
      ...it, 
      earned: isEarned,
      earnedAt: earnedBadgeMap[it.id]?.earnedAt,
      redeemed: isRedeemed
    };
  });
 
  // Group badges by category (only active badges)
  const byCategory = itemsWithAuto.filter(it => it.active).reduce((acc, it) => {
    acc[it.category] = acc[it.category] || []
    acc[it.category].push(it)
    return acc
  }, {})
 
  const all = Object.values(byCategory).flat()
  // Total earned badges (including redeemed ones) - for display purposes
  const totalEarnedBadges = all.filter(b => b.earned)
  // Earned badges that are not redeemed - for spending
  const earnedActive = all.filter(b => b.earned && b.redeemed !== true)
  const collected = all.filter(b => b.earned && b.redeemed !== true)
  const toCollect = all.filter(b => !b.earned)
  
  // Debug: Log individual badge details
  console.log('Individual badge details:', all.map(b => ({
    id: b.id,
    title: b.title,
    earned: b.earned,
    redeemed: b.redeemed,
    active: b.active,
    points: b.points
  })));

  // Redeem system: badges as credits the student can spend on goals (now from Firestore)
  // Try both methods to get redemptions: from selectedClass and from getGoalRedemptions
  const classId = selectedClass?.id
  const firestoreRedemptions = getGoalRedemptions?.(classId) || selectedClass?.goalRedemptions || {}
  
  console.log('[Badge Redemptions] Debug:', {
    classId,
    userEmail,
    firestoreRedemptions,
    selectedClassRedemptions: selectedClass?.goalRedemptions
  })
  
  // Build a map of redeemed goals for this student
  const redemptions = { redeemed: {} }
  Object.keys(firestoreRedemptions).forEach(goalId => {
    const entries = firestoreRedemptions[goalId] || []
    const studentEntry = entries.find(e => e.email === userEmail || e.studentId === userEmail)
    if (studentEntry) {
      redemptions.redeemed[goalId] = { badgesSpent: studentEntry.badgesSpent, at: studentEntry.at }
      console.log('[Badge Redemptions] Found redeemed goal:', goalId, studentEntry)
    }
  })
  
  console.log('[Badge Redemptions] Final redemptions map:', redemptions)
  
  const spentTotal = Object.values(redemptions.redeemed || {}).reduce((sum, r) => sum + (r?.badgesSpent || 0), 0)
  
  // Calculate available credits more robustly
  // Count badges that are earned and not redeemed
  const actuallyEarnedBadges = all.filter(b => b.earned && b.redeemed !== true);
  
  // Alternative calculation: count all badges that should be available for spending
  // This includes badges that meet earning conditions even if not yet saved to Firestore
  const badgesAvailableForSpending = all.filter(b => {
    // Badge must be active
    if (!b.active) return false;
    
    // Badge must be earned (either in Firestore or by meeting conditions)
    const isEarned = b.earned;
    if (!isEarned) return false;
    
    // Badge must not be redeemed
    const isRedeemed = b.redeemed === true;
    if (isRedeemed) return false;
    
    return true;
  });
  
  // Use only badges that are earned and not yet redeemed
  const availableCredits = badgesAvailableForSpending.length;
  console.log('Available credits:', availableCredits, 'spent:', spentTotal, 'badgesAvailableForSpending:', badgesAvailableForSpending.length);
  
  // Debug: Log badge calculation details only when relevant data changes
  React.useMemo(() => {
    const info = {
      earnedBadgesFromFirestore,
      earnedBadgeMap,
      all: all.length,
      totalEarnedBadges: totalEarnedBadges.length,
      earnedActive: earnedActive.length,
      collected: collected.length,
      actuallyEarnedBadges: actuallyEarnedBadges.length,
      badgesAvailableForSpending: badgesAvailableForSpending.length,
      spentTotal,
      availableCredits,
      redemptions,
      firestoreRedemptions,
      badgesAvailableForSpendingDetails: badgesAvailableForSpending.map(b => ({
        id: b.id,
        title: b.title,
        earned: b.earned,
        redeemed: b.redeemed,
        active: b.active
      }))
    };
    console.log('Badge calculation debug:', info);
    return info;
  }, [
    earnedBadgesFromFirestore,
    earnedBadgeMap,
    all.length,
    totalEarnedBadges.length,
    earnedActive.length,
    collected.length,
    actuallyEarnedBadges.length,
    badgesAvailableForSpending.length,
    spentTotal,
    availableCredits,
    redemptions,
    firestoreRedemptions
  ]);
  
  const handleRedeem = async (goal) => {
    const already = redemptions.redeemed?.[goal.id]
    if (already) {
      console.log('[handleRedeem] Goal already redeemed:', goal.id)
      alert('You have already redeemed this goal!')
      return
    }
    if (availableCredits < goal.badgesNeeded) {
      console.log('[handleRedeem] Insufficient credits. Need:', goal.badgesNeeded, 'Have:', availableCredits)
      alert(`You need ${goal.badgesNeeded} badges to redeem this goal, but you only have ${availableCredits} available.`)
      return
    }
    
    console.log('[handleRedeem] Starting redemption for goal:', goal.id, 'Need badges:', goal.badgesNeeded)
    
    try {
      const cls = selectedClass
      if (cls) {
        const student = cls.students?.find(s => s.email === userEmail) || { email: userEmail, id: userEmail, name: userEmail }
        
        console.log('[handleRedeem] Student:', student, 'Class:', cls.id)
        
        // Get badges that are earned and not redeemed from Firestore
        const earnedBadgesFromFirestore = typeof getEarnedBadges === 'function' ? getEarnedBadges(cls.id, userEmail) : []
        const unredeemedBadges = earnedBadgesFromFirestore.filter(eb => !eb.redeemed)
        
        console.log('[handleRedeem] Unredeemed badges from Firestore:', unredeemedBadges)
        
        // Take the first N badges to redeem
        const toRedeem = unredeemedBadges.slice(0, goal.badgesNeeded)
        
        if (toRedeem.length < goal.badgesNeeded) {
          console.log('[handleRedeem] Not enough unredeemed badges available')
          alert(`Not enough unredeemed badges available. Need ${goal.badgesNeeded}, found ${toRedeem.length}.`)
          return
        }
        
        console.log('[handleRedeem] Badges to redeem (using Firestore badgeIds):', toRedeem.map(b => ({ badgeId: b.badgeId, earnedAt: b.earnedAt })))
        
        // Save the goal redemption first (with badge IDs) - this will check for duplicate redemption
        const result = await redeemGoal?.(cls.id, goal.id, student, goal.badgesNeeded, badgeIdsToRedeem)
        
        console.log('[handleRedeem] Goal redemption result:', result)
        
        if (!result?.success) {
          console.log('[handleRedeem] Goal redemption failed:', result?.error)
          alert(result?.error || 'Failed to redeem goal. Please try again.')
          return
        }
        
        // Only mark badges as redeemed if goal redemption succeeded
        for (const badgeEntry of toRedeem) {
          console.log('[handleRedeem] Marking badge as redeemed, badgeId:', badgeEntry.badgeId)
          await markBadgeAsRedeemed?.(cls.id, badgeEntry.badgeId, userEmail)
        }
        
        console.log('[handleRedeem] Goal redemption saved successfully!')
        
        // Force a small delay to ensure Firestore propagates the changes
        await new Promise(resolve => setTimeout(resolve, 500))
        
        console.log('[handleRedeem] Redemption complete, UI should update via Firestore listener')
      }
    } catch (error) {
      console.error('[handleRedeem] Failed to redeem goal:', error)
      alert('An error occurred while redeeming the goal. Please try again.')
    }
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <button onClick={onBack} className="text-sm text-pink-600 hover:text-pink-700 font-semibold">← Back</button>
        <h2 className="text-2xl font-bold text-pink-600">Badges</h2>
        <div />
      </div>

      {/* Top: Incentive Goals, Summary, and Custom Badges */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-4">
        {/* Left: Incentive Goals and Custom Badges */}
        <div className="space-y-3">
          <div className="text-xs font-semibold text-pink-600 uppercase tracking-wide">Incentive Goals</div>
          {goals.length === 0 ? (
            <div className="bg-white rounded-xl shadow-sm p-4 text-gray-500 text-sm">No goals set by your teacher yet.</div>
          ) : (
            <div className="space-y-3">
              {goals.map(g => {
                const progress = Math.min(availableCredits / g.badgesNeeded, 1);
                const percent = Math.round(progress * 100);
                const goalReached = progress >= 1;
                const isRedeemed = !!(redemptions.redeemed && redemptions.redeemed[g.id]);
                const redemptionData = redemptions.redeemed?.[g.id];
                
                return (
                  <div
                    key={g.id}
                    className={`rounded-xl border shadow-sm p-4 transition-all duration-300 ${isRedeemed ? 'bg-green-50 border-green-300' : g.active ? 'bg-white border-pink-300 hover:scale-[1.02]' : 'bg-white border-gray-200'} flex flex-col gap-2`}
                    aria-live="polite"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex-1">
                        <div className={`font-bold ${isRedeemed ? 'text-green-700' : g.active ? 'text-pink-700' : 'text-gray-500'}`}>{g.title}</div>
                        {g.description && (
                          <div className={`text-xs ${isRedeemed ? 'text-green-600' : g.active ? 'text-gray-500' : 'text-gray-400'}`}>{g.description}</div>
                        )}
                        <div className={`text-xs mt-1 font-semibold ${isRedeemed ? 'text-green-600' : goalReached ? 'text-green-600' : g.active ? 'text-pink-600' : 'text-gray-500'}`}>
                          {isRedeemed ? (
                            <span className="flex items-center gap-1">
                              <svg className="inline w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" /></svg>
                              Redeemed on {redemptionData?.at ? new Date(redemptionData.at).toLocaleDateString() : 'N/A'}
                            </span>
                          ) : goalReached ? 'Ready to Redeem' : g.statusLabel}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          className={`px-3 py-1.5 text-xs rounded-lg font-semibold transition-colors ${
                            isRedeemed 
                              ? 'bg-green-100 text-green-700 cursor-not-allowed' 
                              : goalReached 
                                ? 'bg-pink-600 text-white hover:bg-pink-700' 
                                : 'bg-gray-200 text-gray-500 cursor-not-allowed'
                          }`}
                          disabled={!goalReached || isRedeemed}
                          onClick={() => handleRedeem(g)}
                          title={isRedeemed ? 'This goal has already been redeemed' : !goalReached ? `Need ${g.badgesNeeded - availableCredits} more badge(s)` : 'Click to redeem this goal'}
                        >
                          {isRedeemed ? '✓ Redeemed' : 'Redeem'}
                        </button>
                      </div>
                    </div>
                    {/* Progress Bar - hidden if redeemed */}
                    {!isRedeemed && (
                      <div className="mt-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="sr-only">Progress: {availableCredits} out of {g.badgesNeeded} badges</span>
                          <span className="text-xs text-gray-600 font-medium">{goalReached ? `${g.badgesNeeded} / ${g.badgesNeeded}` : `${availableCredits} / ${g.badgesNeeded}`} badges available</span>
                          <span className="text-xs text-gray-400">({percent}% complete)</span>
                          {goalReached && (
                            <span className="ml-1 text-green-600" aria-label="Goal reached!" title="Goal reached!">
                              <svg className="inline w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                            </span>
                          )}
                        </div>
                        <div className="w-full h-3 bg-gray-200 rounded-full overflow-hidden relative" aria-hidden="true">
                          <div
                            className={`h-3 rounded-full transition-all duration-700 ease-in-out ${goalReached ? 'bg-green-500' : 'bg-gradient-to-r from-pink-500 to-pink-400'}`}
                            style={{ width: `${percent}%` }}
                          ></div>
                        </div>
                      </div>
                    )}
                    {/* Show redemption info if redeemed */}
                    {isRedeemed && redemptionData && (
                      <div className="mt-2 pt-2 border-t border-green-200">
                        <div className="text-xs text-green-700">
                          <span className="font-semibold">{redemptionData.badgesSpent}</span> badge{redemptionData.badgesSpent !== 1 ? 's' : ''} spent for this goal
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Custom Badges Section removed as requested */}
        </div>
        {/* Right: unified Badges Earned card with collected list */}
        <div className="lg:sticky lg:top-4 h-max">
          <div className="bg-white rounded-xl shadow-md p-5">
            <div className="mb-3">
              <div className="text-xs uppercase tracking-wide text-gray-500">Badges Earned</div>
              <div className="mt-1 text-2xl font-extrabold text-pink-600">
                {totalEarnedBadges.length}/{all.filter(b=>b.active).length}
              </div>
              <div className="text-xs text-gray-500">Available to spend: {availableCredits}</div>
            </div>
            {/* Collected badges inline list */}
            <div className="mt-2">
              {collected.length > 0 ? (
                <div className="flex flex-col gap-2 max-h-80 overflow-y-auto pr-1">
                  {collected.map(b => {
                    const earnedDate = b.earnedAt
                      ? new Date(b.earnedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
                      : 'Recently';
                    const desc = b.description || b.subtitle || `Collect ${b.points || 0} points`;
                    return (
                      <div
                        key={b.id}
                        className="flex items-center justify-between rounded-lg border px-3 py-2 bg-green-50 border-green-200"
                      >
                        <div className="min-w-0 mr-3">
                          <div className="text-sm font-bold text-green-700 truncate">{b.title}</div>
                          <div className="text-xs text-gray-600 truncate">{desc}</div>
                          <div className="text-[11px] text-gray-400 mt-0.5">Collected: {earnedDate}</div>
                        </div>
                        <svg className="w-4 h-4 text-green-600 opacity-80 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-xs text-gray-500">No collected badges yet.</div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Collected Badges moved inside the Badges Earned card above */}
        
        {/* Badges to Collect Section */}
      <div className="mt-4">
        {toCollect.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-sm p-6 text-center text-gray-500">
            {collected.length > 0 ? 'No more badges to collect! Great job!' : 'No badges available yet.'}
          </div>
        ) : (
          <div className="bg-white rounded-2xl shadow-lg p-5 border border-pink-100">
            <h3 className="text-lg font-bold text-pink-700 mb-3">Badges to Collect</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {toCollect.map(b => {
                const earnedHighlight = b.earned ? 'bg-gradient-to-r from-pink-50 to-white' : ''
                const glow = b.recent ? 'ring-2 ring-pink-300' : ''
                return (
                  <div
                    key={b.id}
                    className={`flex items-center justify-between rounded-xl border p-4 bg-white border-pink-200 ${earnedHighlight} ${glow} transition-all duration-200 hover:shadow-md`}
                  >
                    <div>
                      <div className="font-bold text-pink-700">{b.title}</div>
                      {(b.description || b.subtitle) ? (
                        <div className="text-xs text-gray-500">{b.description || b.subtitle}</div>
                      ) : (
                        <div className="text-xs text-gray-500">Collect {b.points || 0} points</div>
                      )}
                    </div>
                    <div />
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
