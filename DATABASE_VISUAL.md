# 🗄️ Gamified Classroom Database Visual Structure

## 📊 Firestore Database Hierarchy

```
🔥 Firestore Database (classr-1752b)
│
├── 👤 users/
│   │
│   ├── 📄 {userId} (User Profile)
│   │   ├── username: "Teacher Gallardo"
│   │   ├── role: "teacher" | "student"
│   │   ├── first_name: "Marielle Geibrielle"
│   │   ├── middle_name: "Villarta"
│   │   ├── last_name: "Gallardo"
│   │   ├── id_number: "17000"
│   │   └── email: "gallardomgv@nu-teachers.edu.ph"
│   │
│   ├── 📁 classes/
│   │   │
│   │   ├── 📄 {classId} (Class Document)
│   │   │   ├── id: "1760678402363"
│   │   │   ├── name: "Physics"
│   │   │   ├── strand: "ABM" | "STEM" | "HUMSS" | "GAS"
│   │   │   ├── teacher: "Teacher Gallardo"
│   │   │   ├── ownerUid: "Z9IIjVs39VWthyLrXksw0b1Z8uA3"
│   │   │   ├── students: [Array of student objects]
│   │   │   ├── sessions: [Array of session objects]
│   │   │   ├── badges: [Array of available badges]
│   │   │   ├── goals: [Array of reward goals]
│   │   │   ├── rewardLog: {Object}
│   │   │   ├── goalRedemptions: {Object}
│   │   │   └── earnedBadges: {Object}
│   │   │
│   │   ├── 📁 sessions/
│   │   │   │
│   │   │   ├── 📄 {sessionId} (Session Document)
│   │   │   │   ├── id: "session123"
│   │   │   │   ├── classId: "1760678402363"
│   │   │   │   ├── startTime: "2024-01-15T10:00:00Z"
│   │   │   │   ├── endTime: "2024-01-15T11:00:00Z"
│   │   │   │   ├── active: true
│   │   │   │   └── attendance: {Object}
│   │   │   │
│   │   │   └── 📁 attendance/
│   │   │       │
│   │   │       └── 📄 {attendanceId} (Attendance Record)
│   │   │           ├── studentId: "student1"
│   │   │           ├── status: "present" | "absent" | "late"
│   │   │           ├── timestamp: "2024-01-15T10:05:00Z"
│   │   │           └── points: 10
│   │   │
│   │   └── 📁 reports/
│   │       │
│   │       └── 📄 {reportId} (Session Report)
│   │           ├── sessionId: "session123"
│   │           ├── classId: "1760678402363"
│   │           ├── attendanceCount: 25
│   │           ├── presentCount: 23
│   │           ├── absentCount: 2
│   │           ├── participationScore: 85
│   │           └── generatedAt: "2024-01-15T11:00:00Z"
│   │
│   ├── 📁 quizzes/
│   │   │
│   │   ├── 📄 {quizId} (Quiz Document)
│   │   │   ├── id: "1760846718065"
│   │   │   ├── name: "AI Test"
│   │   │   ├── description: "Test quiz about AI concepts"
│   │   │   ├── questions: [Array of question objects]
│   │   │   ├── questionOrder: "fixed" | "shuffled"
│   │   │   ├── instructions: "Read carefully"
│   │   │   ├── passPercentage: 60
│   │   │   ├── passMessage: "Great job!"
│   │   │   ├── failMessage: "Try again!"
│   │   │   ├── maxAttempts: 1
│   │   │   ├── timeMode: "total" | "per_question"
│   │   │   ├── totalTimeMinutes: 60
│   │   │   ├── perQuestionSeconds: 60
│   │   │   ├── activationHours: 5
│   │   │   ├── allowSkip: true
│   │   │   ├── allowGoBack: true
│   │   │   ├── activated: true
│   │   │   ├── deployedTo: "1760678402363"
│   │   │   ├── deployedAt: "2024-01-15T10:00:00Z"
│   │   │   ├── status: "saved" | "deployed" | "archived"
│   │   │   ├── ownerUid: "Z9IIjVs39VWthyLrXksw0b1Z8uA3"
│   │   │   ├── createdAt: "2024-01-15T09:00:00Z"
│   │   │   └── updatedAt: "2024-01-15T10:00:00Z"
│   │   │
│   │   └── 📁 questionChunks/ (For Large Quizzes)
│   │       │
│   │       └── 📄 {chunkId} (Question Chunk)
│   │           ├── chunkIndex: 0
│   │           ├── questions: [Array of question objects]
│   │           ├── quizId: "1760846718065"
│   │           └── createdAt: "2024-01-15T09:00:00Z"
│   │
│   └── 📁 quizAttempts/
│       │
│       └── 📄 {attemptId} (Quiz Attempt)
│           ├── id: "attempt_1705123456789"
│           ├── studentEmail: "student@example.com"
│           ├── quizId: "1760846718065"
│           ├── score: 85
│           ├── passed: true
│           ├── timestamp: "2024-01-15T10:30:00Z"
│           ├── status: "started" | "completed"
│           ├── detail: {Object with answers and feedback}
│           ├── ownerUid: "Z9IIjVs39VWthyLrXksw0b1Z8uA3"
│           └── completedAt: "2024-01-15T10:35:00Z"
│
└── 📁 (No additional collections)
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

## 🔄 Data Relationships

```
👨‍🏫 Teacher (User)
    │
    ├── 📚 Classes
    │   ├── 👥 Students (enrolled)
    │   ├── 📅 Sessions (class meetings)
    │   │   └── ✅ Attendance (per session)
    │   └── 📊 Reports (session analytics)
    │
    ├── 📝 Quizzes
    │   ├── ❓ Questions (quiz content)
    │   └── 📋 Attempts (student submissions)
    │
    └── 👤 Profile (personal info)

👨‍🎓 Student (User)
    │
    ├── 📚 Enrolled Classes (from multiple teachers)
    ├── 📝 Quiz Attempts (across all classes)
    └── 👤 Profile (personal info)
```

## 🎯 Key Design Patterns

### 1. **User-Centric Architecture**
- All data organized under user documents
- Teachers own their classes, quizzes, and attempts
- Students access data through teacher collections

### 2. **Hierarchical Structure**
- Collections → Subcollections → Documents
- Logical grouping of related data
- Efficient querying and security rules

### 3. **Real-time Updates**
- Firestore listeners for live data
- Automatic UI updates
- Offline support with sync

### 4. **Security by Design**
- User-based access control
- Role-based permissions
- Data sanitization and encryption

### 5. **Scalability Features**
- Document size optimization
- Indexed queries
- Efficient data structure

## 📊 Database Statistics

- **Total Collections**: 1 main collection
- **Subcollections**: 6 subcollections
- **Security Rules**: 12+ rule sets
- **Indexes**: 2 composite indexes
- **Document Size Limit**: 1MB (with chunking for large quizzes)
- **Real-time Listeners**: 10+ active listeners
- **Data Encryption**: Client-side sensitive data encryption
- **User Roles**: 2 roles (teacher, student)

This database design supports a comprehensive gamified classroom system with real-time features, security, and scalability for educational institutions.
