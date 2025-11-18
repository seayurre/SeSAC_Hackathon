import { useState, useEffect, useMemo } from 'react'
import { LayoutDashboard, Megaphone, Settings, User, X, Sparkles, RefreshCw, LogOut, GraduationCap } from 'lucide-react'
import axios from 'axios'
import logo from './logo.svg'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

// 하드코딩된 강의 데이터 (컴포넌트 외부로 이동하여 재생성 방지)
const courses = [
  {
    id: 1,
    title: 'Introduction to Psychology',
    code: 'PSY101',
    semester: 'Fall 2024',
    students: 82,
    backgroundImage: 'linear-gradient(135deg, #f5e6d3 0%, #e8c4a0 100%)',
    pattern: 'geometric'
  },
  {
    id: 2,
    title: 'Advanced Algorithms',
    code: 'CS450',
    semester: 'Fall 2024',
    students: 45,
    backgroundImage: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 100%)',
    pattern: 'binary'
  },
  {
    id: 3,
    title: 'Quantum Physics',
    code: 'PHY305',
    semester: 'Spring 2025',
    students: 38,
    backgroundImage: 'linear-gradient(135deg, #0f0c29 0%, #302b63 100%)',
    pattern: 'energy'
  },
  {
    id: 4,
    title: 'Machine Learning',
    code: 'CS580',
    semester: 'Fall 2024',
    students: 52,
    backgroundImage: 'linear-gradient(135deg, #0a1929 0%, #1a3a5a 100%)',
    pattern: 'network'
  }
]

function ProfessorDashboard({ onStartClass, onNavigateToStudent }) {
  const [activePage, setActivePage] = useState('dashboard') // 'dashboard' | 'announcements'
  const [demoStatus, setDemoStatus] = useState({ exists: false, loading: true })
  const [creatingDemo, setCreatingDemo] = useState(false)
  const [resettingDemo, setResettingDemo] = useState(false)
  const [reloadingDemo, setReloadingDemo] = useState(false)
  const [showProfileModal, setShowProfileModal] = useState(false)

  // 각 course의 패턴 데이터를 고정하기 위한 useMemo
  const coursesWithPatterns = useMemo(() => {
    // 각 course에 대해 고정된 랜덤 시드 생성
    const generateBinaryPattern = (seed) => {
      const rng = (() => {
        let seedValue = seed
        return () => {
          seedValue = (seedValue * 9301 + 49297) % 233280
          return seedValue / 233280
        }
      })()
      return Array.from({ length: 20 }, () =>
        Array.from({ length: 30 }, () => rng() > 0.5 ? '1' : '0').join('')
      ).join('\n')
    }

    const generateEnergyLines = (seed) => {
      const rng = (() => {
        let seedValue = seed
        return () => {
          seedValue = (seedValue * 9301 + 49297) % 233280
          return seedValue / 233280
        }
      })()
      return Array.from({ length: 15 }, (_, i) => ({
        x1: rng() * 100,
        y1: rng() * 100,
        x2: rng() * 100,
        y2: rng() * 100
      }))
    }

    const generateNetworkNodes = (seed) => {
      const rng = (() => {
        let seedValue = seed
        return () => {
          seedValue = (seedValue * 9301 + 49297) % 233280
          return seedValue / 233280
        }
      })()
      return Array.from({ length: 20 }, (_, i) => {
        const x = 50 + (rng() - 0.5) * 60
        const y = 50 + (rng() - 0.5) * 60
        const nextX = 50 + (rng() - 0.5) * 60
        const nextY = 50 + (rng() - 0.5) * 60
        return { x, y, nextX, nextY }
      })
    }

    return courses.map((course) => {
      const seed = course.id * 1000 // course.id를 기반으로 시드 생성
      let patternData = null

      if (course.pattern === 'binary') {
        patternData = generateBinaryPattern(seed)
      } else if (course.pattern === 'energy') {
        patternData = generateEnergyLines(seed)
      } else if (course.pattern === 'network') {
        patternData = generateNetworkNodes(seed)
      }

      return { ...course, patternData }
    })
  }, [])

  // 하드코딩된 공지사항 데이터
  const announcements = [
    {
      id: 1,
      title: 'Midterm Exam Schedule',
      content: 'The midterm exam for all courses will be held on November 15th, 2024. Please prepare accordingly and review all course materials.',
      date: '2024-10-28',
      category: 'Exam'
    },
    {
      id: 2,
      title: 'Office Hours Update',
      content: 'My office hours have been updated to Tuesdays and Thursdays from 2:00 PM to 4:00 PM. Please schedule appointments in advance.',
      date: '2024-10-25',
      category: 'General'
    },
    {
      id: 3,
      title: 'Assignment Submission Deadline',
      content: 'All assignments for Week 8 must be submitted by Friday, November 1st at 11:59 PM. Late submissions will not be accepted.',
      date: '2024-10-22',
      category: 'Assignment'
    },
    {
      id: 4,
      title: 'Course Materials Available',
      content: 'New course materials and lecture slides for Week 9 have been uploaded to the course portal. Please download and review before the next class.',
      date: '2024-10-20',
      category: 'Course Material'
    }
  ]

  const handleStartClass = (courseId) => {
    // 강의 시작 - LectureNotesScreen으로 이동
    if (onStartClass) {
      onStartClass(courseId)
    }
  }

  const formatDate = (dateString) => {
    const date = new Date(dateString)
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })
  }

  // Check demo lecture status on mount
  useEffect(() => {
    checkDemoStatus()
  }, [])

  const checkDemoStatus = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/lectures/demo/status`)
      setDemoStatus({ ...response.data, loading: false })
    } catch (error) {
      console.error('Error checking demo status:', error)
      setDemoStatus({ exists: false, loading: false, error: true })
    }
  }

  const createDemoLecture = async () => {
    setCreatingDemo(true)
    try {
      const response = await axios.post(`${API_URL}/api/lectures/demo/create`)
      console.log('✅ Demo lecture created:', response.data)
      await checkDemoStatus()
      alert(`Demo lecture created successfully!\n${response.data.transcriptions_created} transcriptions created\nDuration: ${Math.round(response.data.duration_minutes)} minutes`)
    } catch (error) {
      console.error('Error creating demo lecture:', error)
      alert('Failed to create demo lecture: ' + (error.response?.data?.detail || error.message))
    } finally {
      setCreatingDemo(false)
    }
  }

  const resetDemoQuestions = async () => {
    if (!confirm('Are you sure you want to reset all questions for the demo lecture?')) {
      return
    }

    setResettingDemo(true)
    try {
      const response = await axios.delete(`${API_URL}/api/lectures/demo/reset-questions`)
      console.log('✅ Demo questions reset:', response.data)
      await checkDemoStatus()
      alert(`Successfully reset demo lecture!\n${response.data.questions_deleted} questions deleted`)
    } catch (error) {
      console.error('Error resetting demo:', error)
      alert('Failed to reset demo: ' + (error.response?.data?.detail || error.message))
    } finally {
      setResettingDemo(false)
    }
  }

  const reloadDemoFresh = async () => {
    if (!confirm('This will DELETE lecture 999 and reload fresh from dummy_lec.txt.\nAre you sure?')) {
      return
    }

    setReloadingDemo(true)
    try {
      // Delete the demo lecture first
      await axios.delete(`${API_URL}/api/lectures/demo/delete`)
      console.log('🗑️ Demo lecture deleted')

      // Create fresh from txt
      const response = await axios.post(`${API_URL}/api/lectures/demo/create`)
      console.log('✅ Demo lecture reloaded fresh:', response.data)
      await checkDemoStatus()
      alert(`Successfully reloaded demo lecture!\n${response.data.transcriptions_created} transcriptions created`)
    } catch (error) {
      console.error('Error reloading demo:', error)
      alert('Failed to reload demo: ' + (error.response?.data?.detail || error.message))
    } finally {
      setReloadingDemo(false)
    }
  }

  const handleDemoClick = () => {
    if (demoStatus.exists) {
      // Open the demo lecture in LectureNotesScreen
      if (onStartClass) {
        onStartClass(999) // Demo lecture ID
      }
    } else {
      // Create the demo lecture
      createDemoLecture()
    }
  }

  return (
    <div className="min-h-screen bg-gray-100 flex">
      {/* Left Sidebar */}
      {/* <div className="w-64 bg-primary-50 flex flex-col">
        {/* User Profile Section */}
      {/* <div className="p-6 border-b border-primary-200">
          <div className="flex flex-col items-center">
            <div className="w-16 h-16 rounded-full bg-primary-200 flex items-center justify-center mb-3">
              <User className="w-8 h-8 text-primary-600" />
            </div>
            <h3 className="text-gray-900 font-semibold text-lg">Welcome, Seayul</h3>
            <p className="text-primary-600 text-sm font-medium">Professor</p>
          </div>
        </div>

        {/* Navigation Menu */}
      {/* <nav className="flex-1 p-4">
          <button
            onClick={() => setActivePage('dashboard')}
            className={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg mb-2 transition-colors ${activePage === 'dashboard'
              ? 'bg-primary-100 text-primary-700'
              : 'text-gray-700 hover:bg-primary-50'
              }`}
          >
            <LayoutDashboard className="w-5 h-5" />
            <span className="font-medium">Dashboard</span>
          </button>
          <button
            onClick={() => setActivePage('announcements')}
            className={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-colors ${activePage === 'announcements'
              ? 'bg-primary-100 text-primary-700'
              : 'text-gray-700 hover:bg-primary-50'
              }`}
          >
            <Megaphone className="w-5 h-5" />
            <span className="font-medium">Announcements</span>
          </button>
        </nav>
     
      </div> */}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col">
        {/* Top Header */}
        <header className="bg-white border-b border-gray-200 px-8 py-8 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-12 h-12 flex items-center justify-center">
              <img src={logo} alt="SokDak Logo" className="w-14 h-14 object-contain" />
            </div>
            <h1 className="text-3xl font-bold text-gray-900">SokDak</h1>
          </div>
          <div className="flex items-center space-x-4 relative">
            {onNavigateToStudent && (
              <button
                onClick={onNavigateToStudent}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center space-x-2 font-medium"
                title="학생 화면으로 이동"
              >
                <GraduationCap className="w-5 h-5" />
                <span>학생 화면</span>
              </button>
            )}
            <button className="p-3 hover:bg-gray-100 rounded-lg transition-colors">
              <Settings className="w-6 h-6 text-gray-600" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setShowProfileModal(true)
              }}
              className="p-3 hover:bg-gray-100 rounded-lg transition-colors relative"
            >
              <User className="w-6 h-6 text-gray-600" />
            </button>

            {/* Profile Modal - 우측 상단에 표시 */}
            <>
              {/* 배경 오버레이 */}
              <div
                className={`fixed inset-0 z-40 transition-opacity duration-200 ${showProfileModal ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  }`}
                onClick={() => setShowProfileModal(false)}
              />
              {/* 프로필 모달 */}
              <div
                className={`absolute top-full right-0 mt-2 z-50 bg-white rounded-xl shadow-2xl w-80 overflow-hidden transition-all duration-200 ease-out ${showProfileModal
                  ? 'opacity-100 translate-y-0 pointer-events-auto'
                  : 'opacity-0 -translate-y-2 pointer-events-none'
                  }`}
                onClick={(e) => e.stopPropagation()}
              >
                {/* Profile Header */}
                <div className="bg-gradient-to-r from-primary-500 to-primary-600 px-6 py-6">
                  <div className="flex items-center justify-between mb-4">
                    <p className="text-white text-sm font-medium">seayul@university.edu</p>
                    <button
                      onClick={() => setShowProfileModal(false)}
                      className="text-white hover:bg-white/20 rounded-full p-1 transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex flex-col items-center">
                    <div className="w-20 h-20 rounded-full bg-white flex items-center justify-center mb-3 shadow-lg relative">
                      <User className="w-10 h-10 text-primary-600" />
                      <button className="absolute bottom-0 right-0 w-6 h-6 bg-primary-500 rounded-full flex items-center justify-center border-2 border-white">
                        <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                      </button>
                    </div>
                    <h2 className="text-xl font-bold text-white mb-1">Prof. Seayul Choi</h2>
                  </div>
                </div>

                {/* Profile Content */}
                <div className="p-4 space-y-3">
                  <button className="w-full flex items-center justify-center space-x-2 px-4 py-2.5 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors text-sm font-medium">
                    <User className="w-4 h-4" />
                    <span>Profile</span>
                  </button>

                  <button className="w-full flex items-center justify-center space-x-2 px-4 py-2.5 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors text-sm font-medium">
                    <LogOut className="w-4 h-4" />
                    <span>Logout</span>
                  </button>








                </div>
              </div>
            </>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-8 overflow-y-auto">
          {activePage === 'dashboard' && (
            <div>
              <h2 className="text-3xl font-bold text-gray-900 mb-8">My Courses</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {coursesWithPatterns.map((course) => (
                  <div
                    key={course.id}
                    className="bg-white rounded-xl shadow-md overflow-hidden hover:shadow-lg transition-shadow"
                  >
                    {/* Course Card Background */}
                    <div
                      className="h-48 relative"
                      style={{
                        background: course.backgroundImage,
                        position: 'relative',
                        overflow: 'hidden'
                      }}
                    >
                      {/* Pattern Overlay */}
                      {course.pattern === 'geometric' && (
                        <div className="absolute inset-0 opacity-20">
                          <svg width="100%" height="100%">
                            <defs>
                              <pattern id="geometric" x="0" y="0" width="40" height="40" patternUnits="userSpaceOnUse">
                                <circle cx="20" cy="20" r="8" fill="none" stroke="#8b5a3c" strokeWidth="2" />
                                <polygon points="10,20 20,10 30,20 20,30" fill="none" stroke="#8b5a3c" strokeWidth="2" />
                              </pattern>
                            </defs>
                            <rect width="100%" height="100%" fill="url(#geometric)" />
                          </svg>
                        </div>
                      )}
                      {course.pattern === 'binary' && course.patternData && (
                        <div className="absolute inset-0 opacity-30">
                          <div className="font-mono text-primary-300 text-xs p-4 leading-tight">
                            {course.patternData}
                          </div>
                        </div>
                      )}
                      {course.pattern === 'energy' && course.patternData && (
                        <div className="absolute inset-0">
                          <svg width="100%" height="100%">
                            <defs>
                              <linearGradient id={`energyGradient-${course.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
                                <stop offset="0%" stopColor="#ffd700" stopOpacity="0.8" />
                                <stop offset="50%" stopColor="#ff8c00" stopOpacity="0.6" />
                                <stop offset="100%" stopColor="#ff4500" stopOpacity="0.4" />
                              </linearGradient>
                            </defs>
                            {course.patternData.map((line, i) => (
                              <line
                                key={i}
                                x1={`${line.x1}%`}
                                y1={`${line.y1}%`}
                                x2={`${line.x2}%`}
                                y2={`${line.y2}%`}
                                stroke={`url(#energyGradient-${course.id})`}
                                strokeWidth="2"
                              />
                            ))}
                          </svg>
                        </div>
                      )}
                      {course.pattern === 'network' && course.patternData && (
                        <div className="absolute inset-0">
                          <svg width="100%" height="100%">
                            <defs>
                              <radialGradient id={`networkGradient-${course.id}`} cx="50%" cy="50%">
                                <stop offset="0%" stopColor="#00d4ff" stopOpacity="0.8" />
                                <stop offset="100%" stopColor="#0066cc" stopOpacity="0.3" />
                              </radialGradient>
                            </defs>
                            {course.patternData.map((node, i) => (
                              <g key={i}>
                                <circle cx={`${node.x}%`} cy={`${node.y}%`} r="3" fill={`url(#networkGradient-${course.id})`} />
                                {i > 0 && (
                                  <line
                                    x1={`${node.x}%`}
                                    y1={`${node.y}%`}
                                    x2={`${node.nextX}%`}
                                    y2={`${node.nextY}%`}
                                    stroke={`url(#networkGradient-${course.id})`}
                                    strokeWidth="1"
                                    opacity="0.4"
                                  />
                                )}
                              </g>
                            ))}
                          </svg>
                        </div>
                      )}
                    </div>

                    {/* Course Details */}
                    <div className="p-6">
                      <h3 className="text-xl font-bold text-gray-900 mb-2">
                        {course.title} - {course.code}
                      </h3>
                      <p className="text-primary-600 font-medium mb-2">{course.semester}</p>
                      <p className="text-gray-600 text-sm mb-4">
                        {course.students} Students Enrolled
                      </p>
                      <button
                        onClick={() => handleStartClass(course.id)}
                        className="w-full bg-primary-500 hover:bg-primary-600 text-white font-medium py-2.5 px-4 rounded-lg transition-colors"
                      >
                        Start Class
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activePage === 'announcements' && (
            <div>
              <h2 className="text-3xl font-bold text-gray-900 mb-8">Announcements</h2>
              <div className="space-y-4">
                {announcements.map((announcement) => (
                  <div
                    key={announcement.id}
                    className="bg-white rounded-xl shadow-md p-6 hover:shadow-lg transition-shadow"
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex-1">
                        <div className="flex items-center space-x-3 mb-2">
                          <span className="px-3 py-1 bg-primary-100 text-primary-700 text-xs font-semibold rounded-full">
                            {announcement.category}
                          </span>
                          <h3 className="text-xl font-bold text-gray-900">
                            {announcement.title}
                          </h3>
                        </div>
                        <p className="text-gray-600 text-sm mb-3">
                          {formatDate(announcement.date)}
                        </p>
                        <p className="text-gray-700 leading-relaxed">
                          {announcement.content}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  )
}

export default ProfessorDashboard

