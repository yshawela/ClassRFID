import React, { useState, useEffect } from 'react'
// Local title-case helper for display
function formatTitleCase(str) {
  if (!str) return ''
  return String(str).trim().replace(/\s+/g, ' ').toLowerCase().replace(/\b\w/g, c => c.toUpperCase())
}
import { useAuth } from '../contexts/AuthContext'
import { useClassData } from '../contexts/ClassDataContext'
import { useNavigate } from 'react-router-dom'
import NewClassModal from './NewClassModal'
import ClassCard from './ClassCard'
import ClassPage from './ClassPage'
import QuizBuilder from './QuizBuilder'
// Removed QuizChecker per request

const STRANDS = ['ABM', 'STEM', 'HUMSS', 'GAS']

export default function Home() {
  const { user, logout } = useAuth()
  const { classes, addClass, updateClass, deleteClass, activeSessions } = useClassData()
  const navigate = useNavigate()
  const [selectedStrand, setSelectedStrand] = useState('ABM')
  const [modalOpen, setModalOpen] = useState(false)
  const [selectedClass, setSelectedClass] = useState(null)
  const [showQuizBuilder, setShowQuizBuilder] = useState(false)
  // const [showQuizChecker, setShowQuizChecker] = useState(false)
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)
  const [lastActiveSection, setLastActiveSection] = useState({ type: 'strand', value: 'ABM' })
  const [activeClassId, setActiveClassId] = useState(null)
  // Responsive state for mobile sidebar behavior (match Student portal approach)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? window.innerWidth < 768 : true)
  const [isTablet, setIsTablet] = useState(typeof window !== 'undefined' ? (window.innerWidth >= 768 && window.innerWidth < 1024) : false)

  // Keep UI in sync with active class changes immediately
  useEffect(() => {
    setActiveClassId(null)
  }, [])

  // Keep responsive flags updated
  useEffect(() => {
    const onResize = () => {
      const width = window.innerWidth
      const mobile = width < 768
      const tablet = width >= 768 && width < 1024
      setIsMobile(mobile)
      setIsTablet(tablet)
      if (!mobile) setSidebarOpen(false)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  function handleCreate(cls) {
    addClass(cls)
    setSelectedStrand(cls.strand)
    setSelectedClass(cls)
    setShowQuizBuilder(false)
    setModalOpen(false)
  }

  function handleSelectClass(cls) {
    setSelectedClass(cls)
    setShowQuizBuilder(false)
    setLastActiveSection({ type: 'class', value: cls.id })
    // setShowQuizChecker(false)
    // setShowQuizChecker(false)
  }

  function handleUpdateClass(updated) {
    updateClass(updated.id, updated)
    setSelectedClass(updated)
  }

  // Keep the selected class in sync with Firestore updates without refresh
  useEffect(() => {
    if (!selectedClass) return
    const all = [...(classes.ABM||[]), ...(classes.STEM||[]), ...(classes.HUMSS||[]), ...(classes.GAS||[])]
    const latest = all.find(c => c.id === selectedClass.id)
    if (latest && latest !== selectedClass) {
      setSelectedClass(latest)
    }
  }, [classes, selectedClass])

  const navigateToLastActiveSection = () => {
    if (lastActiveSection.type === 'strand') {
      setSelectedStrand(lastActiveSection.value)
      setSelectedClass(null)
    } else if (lastActiveSection.type === 'quizBuilder') {
      setShowQuizBuilder(true)
      setSelectedClass(null)
    } else if (lastActiveSection.type === 'class') {
      // Find the class by ID and set it
      const allClasses = [...(classes.ABM||[]), ...(classes.STEM||[]), ...(classes.HUMSS||[]), ...(classes.GAS||[])]
      const targetClass = allClasses.find(c => c.id === lastActiveSection.value)
      if (targetClass) {
        setSelectedClass(targetClass)
        setSelectedStrand(targetClass.strand)
      } else {
        setSelectedStrand('ABM')
        setSelectedClass(null)
      }
    } else {
      setSelectedStrand('ABM')
      setSelectedClass(null)
    }
  }

  function setActiveClass(id) {
    // Clear sessions for all classes except the active one
    Object.keys(classes).forEach(strand => {
      classes[strand].forEach(cls => {
        if (cls.id !== id && cls.sessionStartedAt) {
          updateClass(cls.id, { sessionStartedAt: null })
        }
      })
    })
    setActiveClassId(id)
    try { localStorage.setItem(activeKey, id || '') } catch {}
    // Notify listeners (e.g., this same page in SPA) immediately
    try { window.dispatchEvent(new Event('active-class-changed')) } catch {}
  }

  function clearActiveClass() {
    setActiveClassId(null)
    try { localStorage.removeItem(activeKey) } catch {}
    try { window.dispatchEvent(new Event('active-class-changed')) } catch {}
  }

  function handleDeleteClass(cls) {
    deleteClass(cls.id)
    setSelectedClass(null)
  }

  const strandList = STRANDS

  const currentClasses = classes[selectedStrand] || []

  return (
    <div
      className={`h-screen overflow-hidden bg-pink-50 flex ${(isMobile || isTablet) && selectedClass ? 'p-0 gap-0' : 'p-4 gap-4'}`}
      style={{ height: '100svh', minHeight: '100svh' }}
    >
      {/* Mobile: Sidebar toggle (hamburger) */}
      {((isMobile || isTablet) || (showQuizBuilder)) && !sidebarOpen && (
        <button
          className="xl:hidden fixed bottom-4 left-4 z-40 bg-pink-600 text-white rounded-full shadow-lg p-3 focus:outline-none focus:ring-2 focus:ring-pink-400 transition-transform duration-150 hover:scale-105 active:scale-95"
          aria-label="Open sidebar"
          onClick={() => setSidebarOpen(true)}
          style={{ boxShadow: '0 4px 16px 0 rgba(255, 0, 128, 0.15)' }}
        >
          <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
      )}

      {/* Left Sidebar - responsive */}
      <aside
        className={`z-30 bg-white shadow-lg flex-shrink-0 flex flex-col rounded-xl overflow-hidden transition-transform duration-300 ease-in-out w-64 xl:w-60
        fixed top-4 left-0 bottom-4 ml-2 xl:ml-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
        ${showQuizBuilder ? 'xl:translate-x-0 xl:static' : 'lg:translate-x-0 lg:static'}`}
      >
        <div className="p-6 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider">Navigation</h3>
          {((isMobile || isTablet) || showQuizBuilder) && sidebarOpen && (
            <button
              className="xl:hidden text-pink-600 bg-pink-50 rounded-full p-1.5 shadow focus:outline-none focus:ring-2 focus:ring-pink-400 transition-transform duration-150 hover:scale-105 active:scale-95"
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
        <nav className="p-4 flex-1 overflow-y-auto overflow-x-hidden">
            <div className="space-y-2">
              {activeClassId && (() => {
                const all = [...(classes.ABM||[]), ...(classes.STEM||[]), ...(classes.HUMSS||[]), ...(classes.GAS||[])]
                const ac = all.find(c => c.id === activeClassId)
                if (!ac) return null
                return (
                  <div className="mb-3 p-3 rounded-md bg-pink-50 border border-pink-100">
                    <div className="text-xs text-pink-600">Active class</div>
                    <div className="text-sm font-semibold text-pink-700 truncate">{ac.name}</div>
                  </div>
                )
              })()}
              {strandList.map(s => (
                <button
                  key={s}
                  onClick={() => { 
                    setSelectedStrand(s); 
                    setSelectedClass(null); 
                    setShowQuizBuilder(false); 
;
                    setLastActiveSection({ type: 'strand', value: s });
                  }}
                  className={`w-full text-left px-4 py-3 rounded-lg transition-colors ${
                    !showQuizBuilder && selectedStrand === s
                      ? 'bg-pink-100 text-pink-700 border-l-4 border-pink-600 font-medium'
                      : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                  }`}
                >
                  📚 {s}
                  <div className="text-xs text-gray-500 mt-1">
                    {(classes[s] || []).length} {(classes[s] || []).length === 1 ? 'class' : 'classes'}
                    {(() => {
                      try {
                        const hasActive = (classes[s] || []).some(c => activeSessions?.[c.id])
                        return hasActive ? ' • Active session' : ''
                      } catch { return '' }
                    })()}
                  </div>
                </button>
              ))}
            </div>
        </nav>
        {/* Bottom action section */}
        <div className="p-4 border-t border-gray-200 space-y-2">
          <button
            onClick={() => { 
              setShowQuizBuilder(true); 
;
              setSelectedClass(null); 
              setLastActiveSection({ type: 'quizBuilder', value: null });
              if (isMobile) setSidebarOpen(false)
            }}
            className={`w-full px-4 py-2 rounded-lg font-bold transition-all shadow-md ${
              showQuizBuilder 
                ? 'bg-gradient-to-r from-pink-700 to-pink-800 text-white ring-4 ring-pink-300 ring-opacity-50 shadow-lg transform scale-[1.02] border-2 border-pink-400' 
                : 'bg-gradient-to-r from-pink-600 to-pink-700 text-white hover:from-pink-700 hover:to-pink-800'
            }`}
            style={{ textShadow: '0 1px 3px rgba(0,0,0,0.3)' }}
          >
            Quiz Builder
          </button>
          <button
            onClick={() => setShowLogoutConfirm(true)}
            className="w-full px-4 py-2 rounded-lg bg-red-100 text-red-700 hover:bg-red-200 transition-colors"
          >
            🔓 Logout
          </button>
        </div>
      </aside>

    {/* Mobile overlay when sidebar open */}
    {((isMobile || isTablet) || showQuizBuilder) && sidebarOpen && (
      <div
        className="xl:hidden fixed inset-0 z-20 backdrop-blur-sm bg-transparent"
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />
    )}

    {/* Right Side Main Area (independent scroll) */}
  <div className={`flex-1 flex flex-col min-w-0 h-full ${isMobile && selectedClass ? '' : ''}`}>
        {!(isMobile && selectedClass) && !((isTablet) && selectedClass) && (
          <header className="pl-4 pr-6 md:pl-2 md:pr-10 py-2 border-b flex flex-col items-start justify-center text-left">
            <h1 className="text-3xl font-extrabold leading-tight text-pink-700 tracking-tight">Class.r - Teacher Dashboard</h1>
            <p className="text-sm text-pink-600 mt-0.5">Welcome, {formatTitleCase(user?.username) || user?.email} | Attendance and Gamified Pointing System</p>
          </header>
        )}
      <div className={`flex-1 flex flex-col ${(isMobile || isTablet) && (selectedClass || showQuizBuilder) ? 'px-0 pt-0 pb-0' : 'px-4 pt-3 pb-4'} md:px-6 lg:px-8 gap-3 min-h-0 overflow-y-auto overflow-x-hidden`}>
          {showQuizBuilder ? (
            <div className="flex-1 overflow-y-auto rounded-lg"> <QuizBuilder /> </div>
          ) : (
            <>
              {!( (isMobile || isTablet) && selectedClass ) && (
              <div className="flex-shrink-0 mb-1">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-bold text-pink-700">{selectedStrand} Classes</h2>
                  {!selectedClass && !modalOpen && currentClasses.length > 0 && (
                    <button
                      onClick={() => setModalOpen(true)}
                      className="px-3 py-1.5 md:px-4 md:py-2 rounded-full bg-gradient-to-r from-pink-600 to-pink-700 text-white font-bold hover:from-pink-700 hover:to-pink-800 transition-colors shadow text-sm md:text-base"
                      style={{ textShadow: '0 1px 3px rgba(0,0,0,0.3)' }}
                    >
                      Create Class
                    </button>
                  )}
                </div>
                {!selectedClass && (
                  <p className="text-sm text-pink-600 mt-1">Manage your {selectedStrand} strand classes and activities</p>
                )}
              </div>
              )}
              <main className="flex-1 overflow-y-auto">
                {selectedClass ? (
                  <ClassPage cls={selectedClass} onBack={() => setSelectedClass(null)} onUpdateClass={handleUpdateClass} onDeleteClass={handleDeleteClass} />
                ) : (
                  <>
                    {/* If no classes in selected strand, show placeholder */}
                    {currentClasses.length === 0 ? (
                      <section className="py-20 flex items-center justify-center">
                        <div className="text-center">
                          <div className="rounded-2xl p-12 shadow-md text-center" style={{ background: 'rgba(255,255,255,0.5)', backdropFilter: 'blur(6px)', border: '1px solid rgba(255,255,255,0.3)' }}>
                            <h2 className="text-xl font-bold text-pink-700">No groups available for this strand.</h2>
                            <p className="text-sm text-pink-600 mt-2">Create your first class to get started</p>
                            <div className="mt-6">
                              <button onClick={() => setModalOpen(true)} className="px-6 py-3 rounded-full bg-gradient-to-r from-pink-600 to-pink-700 text-white font-bold shadow hover:from-pink-700 hover:to-pink-800" style={{ textShadow: '0 1px 3px rgba(0,0,0,0.3)' }}>Create Class</button>
                            </div>
                          </div>
                        </div>
                      </section>
                    ) : (
                      <section className="flex gap-6">
                        <div className="flex-1">
                          <div className="space-y-4">
                            {currentClasses.map(c => (
                              <ClassCard key={c.id} cls={c} onSelect={handleSelectClass} onDeleteClass={handleDeleteClass} />
                            ))}
                          </div>
                        </div>

                        <aside className="w-80 flex-shrink-0">
                          <div className="rounded-2xl p-6 shadow-sm bg-white border border-gray-100">
                            <div className="text-sm text-gray-400 italic">Select a class to view details</div>
                          </div>
                        </aside>
                      </section>
                    )}
                  </>
                )}
              </main>
            </>
          )}
        </div>
      </div>

      <NewClassModal open={modalOpen} onClose={() => setModalOpen(false)} onCreate={handleCreate} defaultStrand={selectedStrand} teacherName={user?.username} />
      
      {/* Logout Confirmation Modal */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-40">
          <div className="bg-white rounded-xl shadow-lg p-8 max-w-sm w-full mx-4 relative">
            <div className="text-center">
              <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-red-100 mb-4">
                <span className="text-red-600 text-xl">🔓</span>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Confirm Logout</h3>
              <p className="text-sm text-gray-600 mb-6">
                Are you sure you want to logout? You will need to sign in again to access your dashboard.
              </p>
              <div className="flex space-x-3">
                <button
                  onClick={() => setShowLogoutConfirm(false)}
                  className="flex-1 px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => { 
                    logout(); 
                    navigate('/login'); 
                    setShowLogoutConfirm(false);
                  }}
                  className="flex-1 px-4 py-2 rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors"
                >
                  Logout
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
