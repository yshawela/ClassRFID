# 🗄️ Gamified Classroom Database Design

## Overview
The Gamified Classroom application uses **Firebase Firestore** as its NoSQL database, organized in a hierarchical structure with user-centric collections and subcollections.

## 🏗️ Database Architecture

```
📁 Firestore Database
├── 📁 users/{userId}
│   ├── 📄 User Profile Document
│   ├── 📁 classes/{classId}
│   │   ├── 📄 Class Document
│   │   ├── 📁 sessions/{sessionId}
│   │   │   ├── 📄 Session Document
│   │   │   └── 📁 attendance/{attendanceId}
│   │   │       └── 📄 Attendance Document
│   │   └── 📁 reports/{reportId}
│   │       └── 📄 Session Report Document
│   ├── 📁 quizzes/{quizId}
│   │   ├── 📄 Quiz Document
│   │   └── 📁 questionChunks/{chunkId}
│   │       └── 📄 Question Chunk Document
│   └── 📁 quizAttempts/{attemptId}
│       └── 📄 Quiz Attempt Document
└── 📁 (No additional collections)
```

## 📊 Collection Structure

### 1. **Users Collection** (`/users/{userId}`)

**Purpose**: Store user profiles and all user-related data

**Document Structure**:
```json
{
  "username": "Teacher Gallardo",
  "role": "teacher", // "teacher" | "student"
  "first_name": "Marielle Geibrielle",
  "middle_name": "Villarta", 
  "last_name": "Gallardo",
  "id_number": "17000",
  "email": "gallardomgv@nu-teachers.edu.ph"
}
```

### 2. **Classes Subcollection** (`/users/{userId}/classes/{classId}`)

**Purpose**: Store class information and student enrollments

**Document Structure**:
```json
{
  "id": "1760678402363",
  "name": "Physics",
  "strand": "ABM", // "ABM" | "STEM" | "HUMSS" | "GAS"
  "teacher": "Teacher Gallardo",
  "ownerUid": "Z9IIjVs39VWthyLrXksw0b1Z8uA3",
  "students": [
    {
      "id": "student1",
      "name": "John Doe",
      "email": "john@student.edu.ph"
    }
  ],
  "sessions": [], // Array of session objects
  "badges": [], // Array of available badges
  "goals": [], // Array of reward goals
  "rewardLog": {}, // Student reward history
  "goalRedemptions": {}, // Goal redemption tracking
  "earnedBadges": {} // Student badge achievements
}
```

### 3. **Sessions Subcollection** (`/users/{userId}/classes/{classId}/sessions/{sessionId}`)

**Purpose**: Track individual class sessions

**Document Structure**:
```json
{
  "id": "session123",
  "classId": "1760678402363",
  "startTime": "2024-01-15T10:00:00Z",
  "endTime": "2024-01-15T11:00:00Z",
  "active": true,
  "attendance": {
    "present": ["student1", "student2"],
    "absent": ["student3"],
    "late": ["student4"]
  }
}
```

### 4. **Attendance Subcollection** (`/users/{userId}/classes/{classId}/sessions/{sessionId}/attendance/{attendanceId}`)

**Purpose**: Individual attendance records

**Document Structure**:
```json
{
  "studentId": "student1",
  "status": "present", // "present" | "absent" | "late"
  "timestamp": "2024-01-15T10:05:00Z",
  "points": 10
}
```

### 5. **Quizzes Subcollection** (`/users/{userId}/quizzes/{quizId}`)

**Purpose**: Store quiz content and metadata

**Document Structure**:
```json
{
  "id": "1760846718065",
  "name": "AI Test",
  "description": "Test quiz about AI concepts",
  "questions": [
    {
      "id": "q1",
      "text": "What is AI?",
      "type": "mc", // "mc" | "essay"
      "options": ["Option A", "Option B", "Option C"],
      "correctIndex": 0,
      "points": 1,
      "explanation": "AI explanation"
    }
  ],
  "questionOrder": "fixed", // "fixed" | "shuffled"
  "instructions": "Read carefully",
  "passPercentage": 60,
  "passMessage": "Great job!",
  "failMessage": "Try again!",
  "maxAttempts": 1,
  "timeMode": "total", // "total" | "per_question"
  "totalTimeMinutes": 60,
  "perQuestionSeconds": 60,
  "activationHours": 5,
  "allowSkip": true,
  "allowGoBack": true,
  "activated": true,
  "deployedTo": "1760678402363", // Class ID
  "deployedAt": "2024-01-15T10:00:00Z",
  "status": "deployed", // "saved" | "deployed" | "archived"
  "ownerUid": "Z9IIjVs39VWthyLrXksw0b1Z8uA3",
  "createdAt": "2024-01-15T09:00:00Z",
  "updatedAt": "2024-01-15T10:00:00Z"
}
```

### 6. **Question Chunks Subcollection** (`/users/{userId}/quizzes/{quizId}/questionChunks/{chunkId}`)

**Purpose**: Split large quizzes into smaller documents (Firestore 1MB limit)

**Document Structure**:
```json
{
  "chunkIndex": 0,
  "questions": [
    // Array of question objects (same structure as above)
  ],
  "quizId": "1760846718065",
  "createdAt": "2024-01-15T09:00:00Z"
}
```

### 7. **Quiz Attempts Subcollection** (`/users/{userId}/quizAttempts/{attemptId}`)

**Purpose**: Track student quiz attempts and results

**Document Structure**:
```json
{
  "id": "attempt_1705123456789",
  "studentEmail": "student@example.com",
  "quizId": "1760846718065",
  "score": 85,
  "passed": true,
  "timestamp": "2024-01-15T10:30:00Z",
  "status": "completed", // "started" | "completed"
  "detail": {
    "answers": [
      {
        "questionId": "q1",
        "answer": "Option A",
        "correct": true,
        "points": 1
      }
    ],
    "timeSpent": 1800, // seconds
    "aiFeedback": "Good understanding of concepts"
  },
  "ownerUid": "Z9IIjVs39VWthyLrXksw0b1Z8uA3",
  "completedAt": "2024-01-15T10:35:00Z"
}
```

### 8. **Session Reports Subcollection** (`/users/{userId}/classes/{classId}/reports/{reportId}`)

**Purpose**: Generate and store session analytics

**Document Structure**:
```json
{
  "sessionId": "session123",
  "classId": "1760678402363",
  "attendanceCount": 25,
  "presentCount": 23,
  "absentCount": 2,
  "participationScore": 85,
  "generatedAt": "2024-01-15T11:00:00Z"
}
```

## 📋 **Collection Summary**

The database consists of **1 main collection** with **6 subcollections**:

1. **users** - Main collection for user profiles
2. **classes** - Teacher's class management
3. **sessions** - Class session tracking
4. **attendance** - Individual attendance records
5. **reports** - Session analytics and reports
6. **quizzes** - Quiz content and metadata
7. **questionChunks** - Large quiz question storage
8. **quizAttempts** - Student quiz submissions

**Total Collections**: 1 main + 6 subcollections = 7 collections

## 🔐 Security Rules

The database implements comprehensive security rules:

### **User Access Control**:
- Users can only read/write their own profile data
- Students can read user documents to find teachers
- Teachers can manage their own classes and quizzes
- Role-based access: teacher vs student permissions

### **Class Access Control**:
- Students can read all classes (for enrollment)
- Only teachers can create/modify classes
- Students can read sessions and attendance data

### **Quiz Access Control**:
- Students can read all quizzes (for taking quizzes)
- Only teachers can create/modify quizzes
- Quiz attempts are stored under the teacher's collection

### **Attempt Access Control**:
- Teachers can read all attempts for their quizzes
- Students can only read their own attempts
- Students can only create attempts with their email

## 📈 Database Indexes

**Optimized for common queries**:

1. **Quiz Attempts Index**:
   - `quizId` (ASC) + `studentEmail` (ASC) + `timestamp` (DESC)
   - Enables efficient querying of student attempts by quiz

2. **Sessions Index**:
   - `classId` (ASC) + `active` (ASC) + `startTime` (DESC)
   - Enables efficient querying of active sessions by class

## 🚀 Performance Optimizations

### **Document Size Management**:
- Large quizzes are split into multiple documents (questionChunks)
- Firestore 1MB document limit compliance
- Efficient data structure to minimize document size

### **Real-time Listeners**:
- Uses Firestore real-time listeners for live updates
- Automatic reconnection on network issues
- Optimized listener cleanup to prevent memory leaks

### **Data Sanitization**:
- Sensitive data (answer keys) not stored in client-side storage
- User data encrypted in localStorage
- Personal information sanitized for security

## 📈 Database Statistics

- **Total Collections**: 1 main collection
- **Subcollections**: 6 subcollections
- **Security Rules**: 12+ rule sets
- **Indexes**: 2 composite indexes
- **Document Size Limit**: 1MB (with chunking for large quizzes)
- **Real-time Listeners**: 10+ active listeners
- **Data Encryption**: Client-side sensitive data encryption
- **User Roles**: 2 roles (teacher, student)

## 🔄 Data Flow

1. **Teacher Creates Class** → Stored in `/users/{teacherId}/classes/{classId}`
2. **Students Enroll** → Class document updated with student list
3. **Teacher Creates Quiz** → Stored in `/users/{teacherId}/quizzes/{quizId}`
4. **Student Takes Quiz** → Attempt stored in `/users/{teacherId}/quizAttempts/{attemptId}`
5. **Session Tracking** → Real-time updates to session documents
6. **Analytics** → Reports generated from session and attempt data

## 🎯 Key Design Principles

1. **User-Centric**: All data organized under user documents
2. **Scalable**: Hierarchical structure supports growth
3. **Secure**: Comprehensive security rules and data sanitization
4. **Real-time**: Live updates for attendance and quiz tracking
5. **Efficient**: Optimized indexes and document structure
6. **Academic Integrity**: Answer keys stored server-side only

This database design supports a comprehensive gamified classroom system with real-time features, security, and scalability.
