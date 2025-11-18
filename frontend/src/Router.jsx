import { useState } from 'react'
import { Users, BookOpen, FileText, BarChart3 } from 'lucide-react'
import App from './App'
import StudentApp from './StudentApp'
import LectureNotesScreen from './LectureNotesScreen'
import LectureAnalysisScreen from './LectureAnalysisScreen'
import ProfessorDashboard from './ProfessorDashboard'

function Router() {
  const [view, setView] = useState('professor') // 'professor' | 'student' | 'notes' | 'analysis' | null

  if (view === 'professor') {
    return (
      <div>
        <ProfessorDashboard 
          onStartClass={() => setView('notes')} 
          onNavigateToStudent={() => setView('student')}
        />
      </div>
    )
  }

  if (view === 'student') {
    return (
      <div>
        <button
          onClick={() => setView('professor')}
          className="fixed top-4 right-4 z-50 px-4 py-2 bg-gray-800 text-white rounded-lg hover:bg-gray-700 text-sm"
        >
          ← Back to Menu
        </button>
        <StudentApp />
      </div>
    )
  }

  if (view === 'notes') {
    return (
      <div>
        <LectureNotesScreen
          onFinishLecture={() => setView('analysis')}
          onBack={() => setView('professor')}
        />
      </div>
    )
  }

  if (view === 'analysis') {
    return (
      <div>
        <LectureAnalysisScreen
          lectureId={null}
          onBack={() => setView('professor')}
        />
      </div>
    )
  }

  // Landing page (현재는 사용하지 않음 - 기본 뷰가 professor로 설정됨)
  return null
}

export default Router

