import React from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { ClassDataProvider } from './contexts/ClassDataContext'
import { QuizProvider } from './contexts/QuizContext'
import ProtectedRoute from './components/ProtectedRoute'
import Login from './components/Login'
import TeacherHome from './components/TeacherHome'
import StudentHome from './components/StudentHome'
import SecurityCleanup from './components/SecurityCleanup'

// Root redirect component
function RootRedirect() {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div style={{ 
        display: 'flex', 
        justifyContent: 'center', 
        alignItems: 'center', 
        height: '100vh' 
      }}>
        Loading...
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  // Redirect based on user role
  switch (user.role) {
    case 'teacher':
      return <Navigate to="/teacher-home" replace />
    case 'student':
      return <Navigate to="/student-home" replace />
    default:
      return <Navigate to="/login" replace />
  }
}

export default function App() {
  return (
    <AuthProvider>
      <ClassDataProvider>
        <QuizProvider>
          <SecurityCleanup />
          <Router>
          <div className="App cute-bg min-h-screen">
            <Routes>
              {/* Root route with role-based redirect */}
              <Route path="/" element={<RootRedirect />} />
              
            {/* Public routes */}
            <Route path="/login" element={<Login />} />
            
            {/* Protected routes */}
            <Route 
              path="/teacher-home" 
              element={
                <ProtectedRoute allowedRoles={['teacher']}>
                  <TeacherHome />
                </ProtectedRoute>
              } 
            />
            
            <Route 
              path="/student-home" 
              element={
                <ProtectedRoute allowedRoles={['student']}>
                  <StudentHome />
                </ProtectedRoute>
              } 
            />
              
              {/* Legacy home route - redirect based on role */}
              <Route 
                path="/home" 
                element={<Navigate to="/" replace />} 
              />
              
              {/* Catch all - redirect to home */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
        </Router>
        </QuizProvider>
      </ClassDataProvider>
    </AuthProvider>
  )
}
