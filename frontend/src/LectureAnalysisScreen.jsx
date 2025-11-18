import { useState, useRef } from 'react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, Legend } from 'recharts'
import { Download, ArrowLeft, MessageCircle, Brain, AlertCircle } from 'lucide-react'
import html2canvas from 'html2canvas'
import jsPDF from 'jspdf'

// ============================================
// 🧪 TEST: 하드코딩된 테스트용 강의 분석 데이터
// ============================================
// 이 데이터는 기능 테스트를 위한 것입니다.
// 실제 사용 시에는 API에서 데이터를 가져오도록 수정하세요.
// ============================================
const TEST_LECTURE_DATA = {
  title: 'Introduction to Quantum Mechanics',
  professor: 'Dr. Eleanor Vance',
  date: 'October 26, 2023',
  totalQuestions: 82,
  overallUnderstanding: 85,
  mostConfusingTopic: 'Wave-Particle Duality',
  questionsByTopic: [
    { topic: 'Superposition', count: 18 },
    { topic: 'Wave-Particle Duality', count: 25 },
    { topic: 'Quantum Tunneling', count: 12 },
    { topic: "Heisenberg's Principle", count: 15 },
    { topic: "Schrödinger's Cat", count: 12 }
  ],
  frequentlyAskedQuestions: [
    { question: 'Can a particle be in two places at once?', count: 12 },
    { question: 'How does observation affect a quantum system?', count: 9 },
    { question: 'What is quantum entanglement in simple terms?', count: 7 },
    { question: 'Is the cat really both dead and alive?', count: 5 }
  ],
  engagementTimeline: [
    { time: '0:00', questions: 2, engagement: 'low' },
    { time: '5:00', questions: 3, engagement: 'low' },
    { time: '10:00', questions: 5, engagement: 'low' },
    { time: '15:00', questions: 8, engagement: 'medium' },
    { time: '20:00', questions: 12, engagement: 'high' },
    { time: '25:00', questions: 10, engagement: 'high' },
    { time: '30:00', questions: 7, engagement: 'medium' },
    { time: '35:00', questions: 4, engagement: 'low' },
    { time: '40:00', questions: 9, engagement: 'medium' },
    { time: '45:00', questions: 6, engagement: 'low' },
    { time: '50:00', questions: 3, engagement: 'low' }
  ]
}
// ============================================

// 참여도에 따른 색상 반환
const getEngagementColor = (engagement) => {
  switch (engagement) {
    case 'high':
      return '#ef4444' // red-500
    case 'medium':
      return '#f97316' // orange-500
    case 'low':
      return '#22c55e' // green-500
    default:
      return '#22c55e'
  }
}

// 그라데이션 색상 생성 (점 사이의 색상)
const getGradientColor = (current, next) => {
  if (!next) return getEngagementColor(current.engagement)

  const currentColor = getEngagementColor(current.engagement)
  const nextColor = getEngagementColor(next.engagement)

  // 중간 참여도면 주황색
  if (current.engagement === 'medium') return '#f97316'
  // 높은 참여도면 빨간색
  if (current.engagement === 'high') return '#ef4444'
  // 낮은 참여도면 초록색
  return '#22c55e'
}

function LectureAnalysisScreen({ lectureId, onBack }) {
  const [lectureData] = useState(TEST_LECTURE_DATA)
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false)
  const contentRef = useRef(null)

  // 참여도 타임라인 데이터를 그래프용으로 변환
  // 각 구간별로 별도의 dataKey를 추가하여 별도 Line으로 그릴 수 있도록 함
  const totalSegments = lectureData.engagementTimeline.length - 1
  const engagementData = lectureData.engagementTimeline.map((item, index) => {
    const data = {
      time: item.time,
      questions: item.questions,
      engagement: item.engagement,
      color: getEngagementColor(item.engagement)
    }

    // 각 구간별로 별도의 필드 추가
    // segment_0은 첫 번째(index 0)와 두 번째(index 1) 점 사이의 선
    // segment_1은 두 번째(index 1)와 세 번째(index 2) 점 사이의 선 등
    for (let segIdx = 0; segIdx < totalSegments; segIdx++) {
      const segmentKey = `segment_${segIdx}`
      // 해당 구간의 시작점(index === segIdx) 또는 끝점(index === segIdx + 1)이면 값을 설정
      if (index === segIdx || index === segIdx + 1) {
        data[segmentKey] = item.questions
      } else {
        data[segmentKey] = null
      }
    }

    return data
  })

  // 각 구간별 그라데이션 정보
  const segmentLines = []
  for (let i = 0; i < engagementData.length - 1; i++) {
    const current = engagementData[i]
    const next = engagementData[i + 1]
    segmentLines.push({
      dataKey: `segment_${i}`,
      color: current.color,
      nextColor: next.color
    })
  }

  const handleExportPDF = async () => {
    if (!contentRef.current) return

    setIsGeneratingPDF(true)
    try {
      // PDF 생성에 필요한 요소들을 표시
      const contentElement = contentRef.current

      // 버튼들을 숨기기
      const backButton = contentElement.querySelector('button[class*="hover:bg-gray-100"]')
      const exportButton = contentElement.querySelector('button[class*="bg-primary-500"]')
      const backButtonStyle = backButton ? backButton.style.display : null
      const exportButtonStyle = exportButton ? exportButton.style.display : null

      if (backButton) backButton.style.display = 'none'
      if (exportButton) exportButton.style.display = 'none'

      // html2canvas로 페이지를 이미지로 변환
      const canvas = await html2canvas(contentElement, {
        scale: 2, // 고해상도를 위해 스케일 증가
        useCORS: true,
        logging: false,
        backgroundColor: '#f9fafb', // bg-gray-50과 유사한 색상
        windowWidth: contentElement.scrollWidth,
        windowHeight: contentElement.scrollHeight,
      })

      // 버튼들을 다시 보이게 하기
      if (backButton) backButton.style.display = backButtonStyle || ''
      if (exportButton) exportButton.style.display = exportButtonStyle || ''

      const imgData = canvas.toDataURL('image/png')

      // PDF 생성 (A4 크기, 세로 방향)
      const pdf = new jsPDF('p', 'mm', 'a4')
      const pdfWidth = pdf.internal.pageSize.getWidth()
      const pdfHeight = pdf.internal.pageSize.getHeight()
      const imgWidth = canvas.width
      const imgHeight = canvas.height
      const ratio = Math.min(pdfWidth / imgWidth, pdfHeight / imgHeight)
      const imgScaledWidth = imgWidth * ratio
      const imgScaledHeight = imgHeight * ratio

      // 첫 페이지에 이미지 추가
      pdf.addImage(imgData, 'PNG', 0, 0, imgScaledWidth, imgScaledHeight)

      // 내용이 한 페이지를 넘어가면 추가 페이지 생성
      let heightLeft = imgScaledHeight
      let position = 0

      while (heightLeft >= pdfHeight) {
        position = heightLeft - pdfHeight
        pdf.addPage()
        pdf.addImage(imgData, 'PNG', 0, -position, imgScaledWidth, imgScaledHeight)
        heightLeft -= pdfHeight
      }

      // PDF 다운로드
      const fileName = `Lecture_Analysis_${lectureData.title.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`
      pdf.save(fileName)
    } catch (error) {
      console.error('Error generating PDF:', error)
      alert('PDF 생성 중 오류가 발생했습니다: ' + error.message)
    } finally {
      setIsGeneratingPDF(false)
    }
  }

  return (
    <div ref={contentRef} className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              {onBack && (
                <button
                  onClick={onBack}
                  className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <ArrowLeft className="w-5 h-5 text-gray-600" />
                </button>
              )}
              <div>
                <p className="text-sm text-gray-600">Quantum Physics / Past Lectures / Lecture Analysis</p>
                <h1 className="text-2xl font-bold text-gray-900 mt-1">
                  Lecture Analysis: {lectureData.title}
                </h1>
                <p className="text-sm text-gray-500 mt-1">{lectureData.date}</p>
              </div>
            </div>
            <button
              onClick={handleExportPDF}
              disabled={isGeneratingPDF}
              className="flex items-center space-x-2 px-4 py-2 bg-primary-500 hover:bg-primary-600 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download className="w-4 h-4" />
              <span>{isGeneratingPDF ? 'Generating PDF...' : 'Export as PDF'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8">
        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          {/* Total Questions */}
          <div className="bg-white rounded-lg shadow-sm p-6 border border-gray-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-medium text-gray-600">Total Questions</h3>
              <MessageCircle className="w-5 h-5 text-primary-600" />
            </div>
            <p className="text-4xl font-bold text-gray-900">{lectureData.totalQuestions}</p>
          </div>

          {/* Overall Understanding */}
          <div className="bg-white rounded-lg shadow-sm p-6 border border-gray-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-medium text-gray-600">Overall Understanding</h3>
              <Brain className="w-5 h-5 text-primary-600" />
            </div>
            <p className="text-4xl font-bold text-gray-900">{lectureData.overallUnderstanding}%</p>
          </div>

          {/* Most Confusing Topic */}
          <div className="bg-white rounded-lg shadow-sm p-6 border border-gray-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-medium text-gray-600">Most Confusing Topic</h3>
              <AlertCircle className="w-5 h-5 text-primary-600" />
            </div>
            <p className="text-2xl font-bold text-gray-900">{lectureData.mostConfusingTopic}</p>
          </div>
        </div>

        {/* Charts Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          {/* Questions by Topic */}
          <div className="bg-white rounded-lg shadow-sm p-6 border border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Questions by Topic</h2>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart
                data={lectureData.questionsByTopic}
                layout="vertical"
                margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" />
                <YAxis dataKey="topic" type="category" width={120} />
                <Tooltip />
                <Bar dataKey="count" fill="#542cfc" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Frequently Asked Questions */}
          <div className="bg-white rounded-lg shadow-sm p-6 border border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Frequently Asked Questions</h2>
            <div className="space-y-4">
              {lectureData.frequentlyAskedQuestions.map((faq, index) => (
                <div key={index} className="border-b border-gray-200 pb-4 last:border-0 last:pb-0">
                  <p className="text-sm text-gray-900 mb-1">{faq.question}</p>
                  <p className="text-xs text-gray-500">Asked {faq.count} times</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Lecture Engagement Timeline */}
        <div className="bg-white rounded-lg shadow-sm p-6 border border-gray-200">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Lecture Engagement Timeline</h2>
            <div className="flex items-center space-x-4 text-xs">
              <div className="flex items-center space-x-2">
                <div className="w-3 h-3 rounded-full bg-green-500"></div>
                <span className="text-gray-600">Low</span>
              </div>
              <div className="flex items-center space-x-2">
                <div className="w-3 h-3 rounded-full bg-orange-500"></div>
                <span className="text-gray-600">Medium</span>
              </div>
              <div className="flex items-center space-x-2">
                <div className="w-3 h-3 rounded-full bg-red-500"></div>
                <span className="text-gray-600">High</span>
              </div>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart
              data={engagementData}
              margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
            >
              <defs>
                {/* 각 구간별 그라데이션 생성 */}
                {segmentLines.map((segment, index) => {
                  const gradientId = `segmentGradient-${index}`
                  return (
                    <linearGradient key={gradientId} id={gradientId} x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor={segment.color} />
                      <stop offset="100%" stopColor={segment.nextColor} />
                    </linearGradient>
                  )
                })}
              </defs>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="time" />
              <YAxis />
              <Tooltip />
              {/* 각 구간별로 별도의 Line으로 그리기 */}
              {segmentLines.map((segment, index) => (
                <Line
                  key={`segment-${index}`}
                  type="monotone"
                  dataKey={segment.dataKey}
                  stroke={`url(#segmentGradient-${index})`}
                  strokeWidth={3}
                  dot={false}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              ))}
              {/* 점 표시 - 참여도에 따른 색상 */}
              <Line
                type="monotone"
                dataKey="questions"
                stroke="none"
                dot={(props) => {
                  const { cx, cy, payload, index } = props
                  if (!payload || payload.questions === null) return null
                  return (
                    <circle
                      key={`dot-${index}-${payload.time}`}
                      cx={cx}
                      cy={cy}
                      r={5}
                      fill={payload.color}
                      stroke="white"
                      strokeWidth={2}
                    />
                  )
                }}
                activeDot={{ r: 7 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </main>
    </div>
  )
}

export default LectureAnalysisScreen

