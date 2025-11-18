import { useState, useEffect } from 'react'
import { MessageCircle, AlertCircle, Send, RefreshCw, User, Bot, AlertTriangle } from 'lucide-react'
import { getLectureQuestions, answerQuestion, createWebSocket, sendTestQuestion, testWebSocketBroadcast } from '../api'

export default function QuestionFeed({ lectureId }) {
  const [questions, setQuestions] = useState([])
  const [selectedQuestion, setSelectedQuestion] = useState(null)
  const [answerText, setAnswerText] = useState('')
  const [ws, setWs] = useState(null)
  const [wsConnected, setWsConnected] = useState(false)
  const [testQuestionText, setTestQuestionText] = useState('')
  const [showTestForm, setShowTestForm] = useState(false)

  useEffect(() => {
    if (!lectureId) return

    // Load initial questions
    loadQuestions()

    // Set up WebSocket for real-time question notifications
    let websocket = null
    let isClosed = false
    
    try {
      websocket = createWebSocket(lectureId)
      
      websocket.onopen = () => {
        console.log('✅ WebSocket CONNECTED for lecture', lectureId)
        console.log('   WebSocket ready state:', websocket.readyState)
        setWsConnected(true)
      }
      
      websocket.onmessage = (event) => {
        const data = JSON.parse(event.data)
        console.log('📨 WebSocket message received:', data)
        console.log('   Message type:', data.type)
        
        if (data.type === 'important_question' || data.type === 'new_question') {
          console.log('🔔 QUESTION NOTIFICATION RECEIVED!')
          
          // Play notification sound for important questions
          if (data.type === 'important_question') {
            playNotificationSound()
          }
          
          // Reload questions with a small delay to ensure DB commit completes
          console.log('🔄 Reloading questions due to:', data.type)
          setTimeout(() => {
            loadQuestions()
          }, 300)
        } else if (data.type === 'pong') {
          console.log('💓 Heartbeat pong received')
        }
      }

      websocket.onerror = (error) => {
        // Suppress errors from React StrictMode double mounting
        if (!isClosed) {
          console.warn('⚠️ WebSocket error:', error)
        }
      }

      websocket.onclose = (event) => {
        if (!isClosed) {
          console.log('❌ WebSocket CLOSED')
          console.log('   Code:', event.code, 'Reason:', event.reason)
          setWsConnected(false)
        }
      }

      setWs(websocket)
    } catch (error) {
      console.error('Failed to create WebSocket:', error)
    }

    return () => {
      isClosed = true
      setWsConnected(false)
      if (websocket && websocket.readyState === WebSocket.OPEN) {
        console.log('🧹 Cleaning up WebSocket connection')
        websocket.close()
      }
    }
  }, [lectureId])

  const loadQuestions = async () => {
    try {
      const data = await getLectureQuestions(lectureId)
      setQuestions(data)
      console.log(`📊 Loaded ${data.length} questions`)
    } catch (error) {
      console.error('Error loading questions:', error)
    }
  }

  const playNotificationSound = () => {
    // Simple beep (optional)
    const audioContext = new (window.AudioContext || window.webkitAudioContext)()
    const oscillator = audioContext.createOscillator()
    const gainNode = audioContext.createGain()
    
    oscillator.connect(gainNode)
    gainNode.connect(audioContext.destination)
    
    oscillator.frequency.value = 800
    oscillator.type = 'sine'
    gainNode.gain.value = 0.1
    
    oscillator.start()
    setTimeout(() => oscillator.stop(), 200)
  }

  const handleAnswer = async () => {
    if (!selectedQuestion || !answerText.trim()) return

    try {
      await answerQuestion(selectedQuestion.question.id, answerText.trim())
      setAnswerText('')
      setSelectedQuestion(null)
      loadQuestions()
      alert('Answer sent successfully!')
    } catch (error) {
      console.error('Error sending answer:', error)
      alert('Failed to send answer')
    }
  }

  const handleTestQuestion = async () => {
    if (!testQuestionText.trim()) return

    try {
      console.log('📝 Sending test question:', testQuestionText)
      await sendTestQuestion(testQuestionText.trim())
      setTestQuestionText('')
      setShowTestForm(false)
      console.log('✅ Test question sent, reloading questions...')
      // Give backend a moment to process
      setTimeout(() => {
        loadQuestions()
      }, 500)
    } catch (error) {
      console.error('Error sending test question:', error)
      alert('Failed to send test question')
    }
  }

  const handleTestWebSocket = async () => {
    try {
      console.log('🧪 Testing WebSocket broadcast...')
      const result = await testWebSocketBroadcast(lectureId)
      console.log('📡 Test result:', result)
      
      if (result.status === 'no_connections') {
        alert(`⚠️ No WebSocket connections found!\n\n${result.message}`)
      } else {
        alert(`✅ Test broadcast sent!\n\nConnections: ${result.connections}\n\nCheck console for WebSocket message.`)
      }
    } catch (error) {
      console.error('Error testing WebSocket:', error)
      alert('Failed to test WebSocket: ' + error.message)
    }
  }

  const formatTime = (seconds) => {
    if (!seconds) return '0:00'
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  // Separate and sort questions - important ones first
  const importantQuestions = questions.filter(q => q.question.is_filtered)
  const aiAnsweredQuestions = questions.filter(q => !q.question.is_filtered)
  const allQuestions = questions
  
  // Sort questions: important first, then by timestamp
  const sortedQuestions = [
    ...importantQuestions.sort((a, b) => b.question.id - a.question.id),
    ...aiAnsweredQuestions.sort((a, b) => b.question.id - a.question.id)
  ]

  return (
    <div className="bg-white rounded-lg shadow-sm h-[600px] flex flex-col">
      <div className="p-4 border-b">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xl font-semibold text-gray-900 flex items-center">
            <MessageCircle className="w-5 h-5 mr-2" />
            Student Questions
          </h2>
          <button
            onClick={loadQuestions}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4 text-gray-600" />
          </button>
        </div>
        
        <div className="flex gap-2 text-sm items-center flex-wrap">
          <span className="px-3 py-1 bg-red-100 text-red-700 rounded-full font-medium flex items-center">
            <User className="w-3 h-3 mr-1" />
            {importantQuestions.length} Needs Professor
          </span>
          <span className="px-3 py-1 bg-primary-100 text-primary-700 rounded-full flex items-center">
            <Bot className="w-3 h-3 mr-1" />
            {aiAnsweredQuestions.length} AI Answered
          </span>
          <span className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full">
            {allQuestions.length} Total
          </span>
          <span className={`px-2 py-1 rounded-full text-xs flex items-center ${
            wsConnected ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
          }`}>
            <span className={`w-2 h-2 rounded-full mr-1 ${
              wsConnected ? 'bg-green-500 animate-pulse' : 'bg-red-500'
            }`}></span>
            {wsConnected ? 'Live' : 'Disconnected'}
          </span>
        </div>

        <div className="mt-3 flex gap-3">
          <button
            onClick={() => setShowTestForm(!showTestForm)}
            className="text-sm text-primary-600 hover:text-primary-700 font-medium"
          >
            {showTestForm ? 'Hide' : 'Send Test Question'}
          </button>
          <button
            onClick={handleTestWebSocket}
            className="text-sm text-purple-600 hover:text-purple-700 font-medium"
          >
            🧪 Test WebSocket
          </button>
        </div>
      </div>

      {showTestForm && (
        <div className="p-4 border-b bg-primary-50">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Test Question
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={testQuestionText}
              onChange={(e) => setTestQuestionText(e.target.value)}
              placeholder="Enter a test question..."
              className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm"
              onKeyPress={(e) => e.key === 'Enter' && handleTestQuestion()}
            />
            <button
              onClick={handleTestQuestion}
              className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 text-sm"
            >
              Send
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-hide">
        {questions.length === 0 ? (
          <div className="text-center text-gray-500 py-12">
            <MessageCircle className="w-12 h-12 mx-auto mb-3 text-gray-400" />
            <p>No questions yet</p>
            <p className="text-sm mt-1">
              Questions from students will appear here
            </p>
          </div>
        ) : (
          <>
            {importantQuestions.length > 0 && (
              <div className="mb-2">
                <h3 className="text-xs font-bold text-red-700 uppercase tracking-wide mb-2 flex items-center">
                  <AlertTriangle className="w-3 h-3 mr-1" />
                  Requires Professor Attention
                </h3>
              </div>
            )}
            {sortedQuestions.map((item, index) => (
              <>
                {index === importantQuestions.length && importantQuestions.length > 0 && (
                  <div className="my-4 border-t-2 border-gray-300 pt-2">
                    <h3 className="text-xs font-bold text-primary-700 uppercase tracking-wide mb-2 flex items-center">
                      <Bot className="w-3 h-3 mr-1" />
                      AI Answered Questions
                    </h3>
                  </div>
                )}
                <div
                  key={item.question.id}
                  className={`border rounded-lg p-4 cursor-pointer transition-all relative ${
                    item.question.is_filtered
                      ? 'border-red-400 bg-red-50 hover:bg-red-100 shadow-md'
                      : 'border-primary-200 bg-primary-50 hover:bg-primary-100'
                  } ${
                    selectedQuestion?.question.id === item.question.id
                      ? 'ring-2 ring-blue-500'
                      : ''
                  }`}
                  onClick={() => setSelectedQuestion(item)}
                >
                  {/* Status Badge */}
                  <div className="absolute top-2 right-2">
                    {item.question.is_filtered ? (
                      <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-bold bg-red-600 text-white shadow-sm">
                        <AlertTriangle className="w-3 h-3 mr-1" />
                        NEEDS PROFESSOR
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold bg-primary-600 text-white shadow-sm">
                        <Bot className="w-3 h-3 mr-1" />
                        AI ANSWERED
                      </span>
                    )}
                  </div>

                  <div className="flex items-start justify-between mb-2 pr-32">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-gray-900">
                        {item.question.student_name}
                      </span>
                      {item.question.is_filtered && (
                        <AlertCircle className="w-4 h-4 text-red-600 animate-pulse" />
                      )}
                    </div>
                    <span className="text-xs text-gray-500">
                      {formatTime(item.question.lecture_time)}
                    </span>
                  </div>

                  <p className="text-sm text-gray-800 mb-3 font-medium">
                    {item.question.question_text}
                  </p>

                  {item.question.is_filtered && item.question.filter_reason && (
                    <div className="mb-3 p-2 bg-red-100 border border-red-300 rounded-md">
                      <p className="text-xs text-red-700 font-semibold flex items-center">
                        <AlertTriangle className="w-3 h-3 mr-1" />
                        {item.question.filter_reason}
                      </p>
                    </div>
                  )}

                  <div className="text-xs text-gray-600 mt-2">
                    {item.answers.length > 0 ? (
                      <div className="space-y-2">
                        {item.answers.map((answer) => (
                          <div 
                            key={answer.id} 
                            className={`rounded-lg p-3 border ${
                              answer.answer_type === 'llm' 
                                ? 'bg-primary-50 border-primary-200' 
                                : 'bg-green-50 border-green-200'
                            }`}
                          >
                            <div className="flex items-center gap-1 mb-1">
                              {answer.answer_type === 'llm' ? (
                                <>
                                  <Bot className="w-3 h-3 text-primary-600" />
                                  <span className="font-bold text-primary-700">AI Response</span>
                                </>
                              ) : (
                                <>
                                  <User className="w-3 h-3 text-green-600" />
                                  <span className="font-bold text-green-700">Professor Response</span>
                                </>
                              )}
                            </div>
                            <div className="text-gray-800 whitespace-pre-wrap max-h-40 overflow-y-auto leading-relaxed">
                              {answer.answer_text}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-2 text-gray-400 italic">
                        No answers yet
                      </div>
                    )}
                  </div>
                </div>
              </>
            ))}
          </>
        )}
      </div>

      {selectedQuestion && (
        <div className="p-4 border-t bg-gray-50">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Answer Question from {selectedQuestion.question.student_name}
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={answerText}
              onChange={(e) => setAnswerText(e.target.value)}
              placeholder="Type your answer..."
              className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              onKeyPress={(e) => e.key === 'Enter' && handleAnswer()}
            />
            <button
              onClick={handleAnswer}
              disabled={!answerText.trim()}
              className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
            >
              <Send className="w-4 h-4 mr-1" />
              Send
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

