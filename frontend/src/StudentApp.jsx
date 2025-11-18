import { useState, useEffect, useCallback } from 'react'
import { BookOpen, MessageSquare, CheckCircle, Sparkles } from 'lucide-react'
import StudentQuestionForm from './components/StudentQuestionForm'
import { getLecture, getStudentQuestions } from './api'

// 데모 데이터
const DEMO_LECTURE = {
  id: 999,
  title: 'Introduction to Machine Learning',
  description: 'This lecture covers the fundamentals of machine learning, including supervised and unsupervised learning algorithms.',
  status: 'active',
  professor_id: 'prof_demo',
  start_time: new Date().toISOString(),
  end_time: null,
  materials: null
}

const DEMO_QUESTIONS_WITH_ANSWERS = [
  {
    question: {
      id: 1,
      lecture_id: 999,
      student_id: 'student_홍길동',
      student_name: '홍길동',
      question_text: '머신러닝과 딥러닝의 차이점이 무엇인가요?',
      timestamp: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
      lecture_time: 1200.5,
      context: null,
      is_filtered: true,
      filter_reason: null,
      notified_professor: false
    },
    answers: [
      {
        id: 1,
        question_id: 1,
        answer_text: '머신러닝은 데이터로부터 패턴을 학습하는 AI의 한 분야이고, 딥러닝은 신경망을 여러 층으로 쌓아 복잡한 패턴을 학습하는 머신러닝의 하위 분야입니다. 딥러닝은 특히 이미지, 음성, 자연어 처리에서 뛰어난 성능을 보입니다.',
        answer_type: 'llm',
        timestamp: new Date(Date.now() - 14 * 60 * 1000).toISOString(),
        sent_to_student: true
      }
    ]
  },
  {
    question: {
      id: 2,
      lecture_id: 999,
      student_id: 'student_홍길동',
      student_name: '홍길동',
      question_text: '지도 학습과 비지도 학습의 예시를 들어주실 수 있나요?',
      timestamp: new Date(Date.now() - 8 * 60 * 1000).toISOString(),
      lecture_time: 2100.2,
      context: null,
      is_filtered: true,
      filter_reason: null,
      notified_professor: false
    },
    answers: [
      {
        id: 2,
        question_id: 2,
        answer_text: '지도 학습의 예시로는 이메일 스팸 분류(입력: 이메일, 출력: 스팸/정상), 집 가격 예측(입력: 집 크기/위치, 출력: 가격)이 있습니다. 비지도 학습의 예시로는 고객 세분화(고객 데이터를 유사한 그룹으로 자동 분류), 이상 탐지(정상 패턴과 다른 데이터 찾기)가 있습니다.',
        answer_type: 'llm',
        timestamp: new Date(Date.now() - 7 * 60 * 1000).toISOString(),
        sent_to_student: true
      }
    ]
  },
  {
    question: {
      id: 3,
      lecture_id: 999,
      student_id: 'student_홍길동',
      student_name: '홍길동',
      question_text: '오버피팅을 방지하는 방법에는 어떤 것들이 있나요?',
      timestamp: new Date(Date.now() - 3 * 60 * 1000).toISOString(),
      lecture_time: 3600.8,
      context: null,
      is_filtered: true,
      filter_reason: null,
      notified_professor: false
    },
    answers: []
  }
]

function StudentApp() {
  const [lectureId, setLectureId] = useState('')
  const [lecture, setLecture] = useState(null)
  const [error, setError] = useState(null)
  const [studentName, setStudentName] = useState('')
  const [questionsWithAnswers, setQuestionsWithAnswers] = useState([])
  const [loadingAnswers, setLoadingAnswers] = useState(false)
  const [isDemoMode, setIsDemoMode] = useState(false)

  const handleJoinLecture = async () => {
    if (!lectureId.trim()) return

    try {
      setError(null)
      const data = await getLecture(parseInt(lectureId))
      
      if (data.status === 'ended') {
        setError('This lecture has ended.')
        setLecture(null)
      } else {
        setLecture(data)
      }
    } catch (err) {
      console.error('Error loading lecture:', err)
      setError('Lecture not found. Please check the ID.')
      setLecture(null)
    }
  }

  const loadStudentQuestions = useCallback(async () => {
    if (!lecture || !studentName.trim()) return
    
    try {
      setLoadingAnswers(true)
      const data = await getStudentQuestions(studentName, lecture.id)
      setQuestionsWithAnswers(data)
    } catch (err) {
      console.error('Error loading questions:', err)
    } finally {
      setLoadingAnswers(false)
    }
  }, [lecture, studentName])

  // Load questions when student name or lecture changes
  useEffect(() => {
    if (lecture && studentName.trim()) {
      loadStudentQuestions()
      // Poll for new answers every 5 seconds
      const interval = setInterval(loadStudentQuestions, 5000)
      return () => clearInterval(interval)
    }
  }, [lecture, studentName, loadStudentQuestions])

  const handleQuestionSubmitted = (submittedStudentName, questionText = null) => {
    setStudentName(submittedStudentName)
    // Reload questions after submission
    if (isDemoMode) {
      // 데모 모드에서는 질문 목록에 새 질문 추가 (시뮬레이션)
      setTimeout(() => {
        const newQuestion = {
          question: {
            id: questionsWithAnswers.length + 1,
            lecture_id: 999,
            student_id: `student_${submittedStudentName}`,
            student_name: submittedStudentName,
            question_text: questionText || '새로 제출한 질문입니다.',
            timestamp: new Date().toISOString(),
            lecture_time: 4000.0,
            context: null,
            is_filtered: true,
            filter_reason: null,
            notified_professor: false
          },
          answers: []
        }
        setQuestionsWithAnswers([newQuestion, ...questionsWithAnswers])
      }, 500)
    } else {
      setTimeout(loadStudentQuestions, 1000)
    }
  }

  const handleDemoMode = () => {
    setIsDemoMode(true)
    setLecture(DEMO_LECTURE)
    setStudentName('홍길동')
    setQuestionsWithAnswers(DEMO_QUESTIONS_WITH_ANSWERS)
    setError(null)
  }

  const handleLeaveDemo = () => {
    setIsDemoMode(false)
    setLecture(null)
    setLectureId('')
    setStudentName('')
    setQuestionsWithAnswers([])
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-4xl mx-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex items-center">
            <BookOpen className="w-8 h-8 mr-3 text-blue-600" />
            <div>
              <h1 className="text-3xl font-bold text-gray-900">
                Student Portal
              </h1>
              <p className="text-sm text-gray-600 mt-1">Ask questions during live lectures</p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        {!lecture ? (
          <div className="bg-white rounded-lg shadow-sm p-8">
            <h2 className="text-2xl font-semibold text-gray-900 mb-6">
              Join a Lecture
            </h2>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Lecture ID
                </label>
                <input
                  type="text"
                  value={lectureId}
                  onChange={(e) => setLectureId(e.target.value)}
                  placeholder="Enter the lecture ID provided by your professor"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-lg"
                  onKeyPress={(e) => e.key === 'Enter' && handleJoinLecture()}
                />
              </div>

              {error && (
                <div className="p-3 bg-red-100 text-red-800 rounded-lg">
                  {error}
                </div>
              )}

              <div className="space-y-3">
                <button
                  onClick={handleJoinLecture}
                  className="w-full px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium text-lg transition-colors"
                >
                  Join Lecture
                </button>
                
                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-gray-300"></div>
                  </div>
                  <div className="relative flex justify-center text-sm">
                    <span className="px-2 bg-white text-gray-500">or</span>
                  </div>
                </div>

                <button
                  onClick={handleDemoMode}
                  className="w-full px-6 py-3 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-lg hover:from-purple-700 hover:to-indigo-700 font-medium text-lg transition-colors flex items-center justify-center space-x-2"
                >
                  <Sparkles className="w-5 h-5" />
                  <span>데모 모드로 체험하기</span>
                </button>
              </div>
            </div>

            <div className="mt-8 p-4 bg-blue-50 rounded-lg">
              <h3 className="font-medium text-gray-900 mb-2">How to use:</h3>
              <ol className="list-decimal list-inside space-y-1 text-sm text-gray-700">
                <li>Get the lecture ID from your professor</li>
                <li>Enter the ID above and click "Join Lecture"</li>
                <li>Ask your questions during the lecture</li>
                <li>Receive AI-generated answers or professor responses</li>
              </ol>
              <div className="mt-3 pt-3 border-t border-blue-200">
                <p className="text-sm text-gray-600">
                  💡 <strong>데모 모드</strong>를 사용하면 실제 강의 ID 없이도 화면을 체험할 수 있습니다.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Lecture Info */}
            <div className="bg-white rounded-lg shadow-sm p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-2">
                {lecture.title}
              </h2>
              {lecture.description && (
                <p className="text-gray-600 mb-4">{lecture.description}</p>
              )}
              <div className="flex items-center text-sm text-gray-500">
                <span className="px-3 py-1 bg-green-100 text-green-700 rounded-full font-medium">
                  {isDemoMode ? 'Demo Mode' : 'Live'}
                </span>
                {isDemoMode && (
                  <span className="ml-2 px-2 py-1 bg-purple-100 text-purple-700 rounded-full text-xs font-medium">
                    데모
                  </span>
                )}
                <button
                  onClick={isDemoMode ? handleLeaveDemo : () => {
                    setLecture(null)
                    setLectureId('')
                    setStudentName('')
                    setQuestionsWithAnswers([])
                  }}
                  className="ml-auto text-blue-600 hover:text-blue-700"
                >
                  Leave Lecture
                </button>
              </div>
            </div>

            {/* Question Form */}
            <StudentQuestionForm 
              lectureId={lecture.id} 
              onQuestionSubmitted={handleQuestionSubmitted}
              isDemoMode={isDemoMode}
              defaultStudentName={isDemoMode ? studentName : ''}
            />

            {/* My Questions & Answers */}
            {studentName && (
              <div className="bg-white rounded-lg shadow-sm p-6">
                <div className="flex items-center mb-4">
                  <MessageSquare className="w-6 h-6 mr-2 text-blue-600" />
                  <h2 className="text-2xl font-semibold text-gray-900">
                    My Questions & Answers
                  </h2>
                </div>

                {loadingAnswers && questionsWithAnswers.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    Loading your questions...
                  </div>
                ) : questionsWithAnswers.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    <p>You haven't asked any questions yet.</p>
                    <p className="text-sm mt-2">Submit a question above to get started!</p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {questionsWithAnswers.map((item) => (
                      <div key={item.question.id} className="border border-gray-200 rounded-lg p-4">
                        {/* Question */}
                        <div className="mb-4">
                          <div className="flex items-start justify-between mb-2">
                            <h3 className="font-semibold text-gray-900">Your Question:</h3>
                            <span className="text-xs text-gray-500">
                              {new Date(item.question.timestamp).toLocaleTimeString()}
                            </span>
                          </div>
                          <p className="text-gray-700 bg-gray-50 p-3 rounded-lg">
                            {item.question.question_text}
                          </p>
                        </div>

                        {/* Answers */}
                        {item.answers && item.answers.length > 0 ? (
                          <div className="space-y-3">
                            {item.answers.map((answer) => (
                              <div key={answer.id} className="border-l-4 border-blue-500 pl-4">
                                <div className="flex items-center mb-1">
                                  <CheckCircle className="w-4 h-4 mr-2 text-blue-500" />
                                  <span className="text-xs font-medium text-gray-600">
                                    {answer.answer_type === 'llm' ? 'AI Answer' : 'Professor Answer'}
                                  </span>
                                  <span className="ml-auto text-xs text-gray-500">
                                    {new Date(answer.timestamp).toLocaleTimeString()}
                                  </span>
                                </div>
                                <p className="text-gray-800 whitespace-pre-wrap">
                                  {answer.answer_text}
                                </p>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-sm text-gray-500 italic">
                            Waiting for answer...
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="mt-12 text-center text-sm text-gray-600 pb-8">
        <p>Powered by AI • Real-time Q&A System</p>
      </footer>
    </div>
  )
}

export default StudentApp

