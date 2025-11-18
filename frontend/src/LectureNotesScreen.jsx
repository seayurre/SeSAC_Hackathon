import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FileText, Upload, Link as LinkIcon, AlertCircle, Maximize2, X, Mic, ChevronLeft, ChevronRight, MessageCircle, Sparkles, User, Send, Archive, Bot, AlertTriangle, Maximize, Minimize2, ArrowLeft } from 'lucide-react'
import DocViewer, { DocViewerRenderers } from '@cyntler/react-doc-viewer'
import '@cyntler/react-doc-viewer/dist/index.css'
import WhisperRecorder from './components/WhisperRecorder'
import { startLecture, createWebSocket, answerQuestion, getLectureQuestions, getTranscriptions, uploadPDF } from './api'
import axios from 'axios'

const SUPPORTED_EXTENSIONS = ['pdf', 'pptx', 'ppt']

const formatBytes = (bytes) => {
  if (!bytes && bytes !== 0) return ''
  const units = ['B', 'KB', 'MB', 'GB']
  let idx = 0
  let size = bytes

  while (size >= 1024 && idx < units.length - 1) {
    size /= 1024
    idx += 1
  }

  return `${size.toFixed(size >= 10 ? 0 : 1)} ${units[idx]}`
}

function getExtensionFromName(name = '') {
  const parts = name.toLowerCase().split('.')
  return parts.length > 1 ? parts.pop() : ''
}

function normalizeExtension(ext) {
  if (ext === 'ppt') return 'pptx'
  return ext
}

const formatTime = (seconds) => {
  const hrs = Math.floor(seconds / 3600)
  const mins = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

const formatTimeAgo = (seconds) => {
  if (!seconds) return 'Just now'
  const mins = Math.floor(seconds / 60)
  if (mins < 1) return 'Just now'
  if (mins === 1) return '1 min ago'
  return `${mins} min ago`
}

function LectureNotesScreen({ onFinishLecture, onBack }) {
  const [inputUrl, setInputUrl] = useState('')
  const [documents, setDocuments] = useState([])
  const [errorMessage, setErrorMessage] = useState('')
  const [selectedFileMeta, setSelectedFileMeta] = useState(null)
  const [isPresentationMode, setIsPresentationMode] = useState(false)
  const [isRecording, setIsRecording] = useState(false)
  const [recordingTime, setRecordingTime] = useState(0)
  const [currentSlide, setCurrentSlide] = useState(1)
  const [totalSlides, setTotalSlides] = useState(1) // Will be updated when document loads
  const [studentNotifications, setStudentNotifications] = useState([])
  const [lectureId, setLectureId] = useState(null)
  const [lectureTitle, setLectureTitle] = useState('')
  const [ws, setWs] = useState(null)
  const [allQuestions, setAllQuestions] = useState([])
  const [showQuestionsSidebar, setShowQuestionsSidebar] = useState(false)
  const [recentTranscriptions, setRecentTranscriptions] = useState([]) // 최근 transcription 저장 (실시간 자막용)
  const [isCaptionVisible, setIsCaptionVisible] = useState(true) // 자막 창 표시 여부
  const [isCaptionExpanded, setIsCaptionExpanded] = useState(false) // 자막 창 확장 여부
  const [manualLectureId, setManualLectureId] = useState('999') // Manual lecture ID input
  const [uploadingPDF, setUploadingPDF] = useState(false) // PDF 업로드 중 상태
  const [isBlobDocument, setIsBlobDocument] = useState(false) // Track if document is a blob (uploaded file)
  const captionScrollRef = useRef(null) // 자막 스크롤 컨테이너 ref
  const blobUrlRef = useRef(null)
  const uploadedFileRef = useRef(null) // Store uploaded file for later use
  const presentationContainerRef = useRef(null)
  const docViewerRef = useRef(null)
  const recordingIntervalRef = useRef(null)

  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current)
      }
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current)
      }
    }
  }, [])

  // 녹음 타이머
  useEffect(() => {
    if (isRecording) {
      recordingIntervalRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1)
      }, 1000)
    } else {
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current)
        recordingIntervalRef.current = null
      }
    }
    return () => {
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current)
      }
    }
  }, [isRecording])

  // useEffect(() => {
  //   const handleFullscreenChange = () => {
  //     const isFullscreen = document.fullscreenElement != null
  //     if (!isFullscreen) {
  //       setIsPresentationMode(false)
  //     }
  //   }

  //   document.addEventListener('fullscreenchange', handleFullscreenChange)
  //   return () => document.removeEventListener('fullscreenchange', handleFullscreenChange)
  // }, [])

  // ESC 키로 사이드바 닫기
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape' && showQuestionsSidebar) {
        setShowQuestionsSidebar(false)
      }
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [showQuestionsSidebar])

  // WebSocket 연결 - 학생 질문 받기
  useEffect(() => {
    if (!lectureId || !isPresentationMode) return

    let websocket = null
    let isClosed = false

    try {
      websocket = createWebSocket(lectureId)

      websocket.onopen = () => {
        console.log('✅ WebSocket CONNECTED for lecture', lectureId)
      }

      websocket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data)
          console.log('📨 WebSocket message received:', data)
          console.log('📨 Message type:', data.type)
          console.log('📨 Full data:', JSON.stringify(data, null, 2))

          if (data.type === 'important_question' || data.type === 'new_question') {
            console.log('🔔 QUESTION NOTIFICATION RECEIVED!')

            // WebSocket 메시지에서 질문 데이터 추출
            // QuestionFeed를 참고하면 data.question이 직접 전달될 수 있음
            const questionData = data.question || data

            if (questionData) {
              const newNotification = {
                id: questionData.id || questionData.question?.id || Date.now(),
                studentName: questionData.student_name || questionData.question?.student_name || 'Anonymous Student',
                question: questionData.question_text || questionData.question?.question_text || questionData.text || '',
                isNew: true,
                isFiltered: questionData.is_filtered || questionData.question?.is_filtered || false,
                timeAgo: questionData.lecture_time || questionData.question?.lecture_time || 120,
                slideNumber: questionData.slide_number || currentSlide
              }

              console.log('📝 Creating notification:', newNotification)

              setStudentNotifications(prev => {
                // 이미 존재하는 질문이면 업데이트, 아니면 추가
                const existingIndex = prev.findIndex(n => n.id === newNotification.id)
                if (existingIndex >= 0) {
                  const updated = [...prev]
                  updated[existingIndex] = { ...newNotification, isNew: true }
                  console.log('🔄 Updated existing notification')
                  return updated
                }
                console.log('➕ Added new notification, total:', prev.length + 1)
                return [newNotification, ...prev]
              })

              // Reload all questions from API
              setTimeout(() => {
                loadQuestions()
              }, 300)

              // 중요 질문이면 알림음 재생
              if (data.type === 'important_question') {
                playNotificationSound()
              }
            } else {
              console.warn('⚠️ No question data in WebSocket message')
            }
          } else if (data.type === 'transcription') {
            // 실시간 자막 받기
            console.log('📝 Transcription received:', data.data?.text?.substring(0, 50) + '...')

            if (data.data && data.data.text) {
              setRecentTranscriptions(prev => {
                // 중복 체크
                const exists = prev.some(t => t.id === data.data.id)
                if (exists) {
                  return prev
                }

                // 새로운 transcription 추가
                const newTranscription = {
                  id: data.data.id,
                  text: data.data.text,
                  start_time: data.data.start_time,
                  end_time: data.data.end_time
                }

                // 전체 transcription 저장 (이전 내용도 유지)
                return [...prev, newTranscription]
              })
            }
          } else if (data.type === 'pong') {
            console.log('💓 Heartbeat pong received')
          }
        } catch (error) {
          console.error('❌ Error parsing WebSocket message:', error)
          console.error('Raw message:', event.data)
        }
      }

      websocket.onerror = (error) => {
        if (!isClosed) {
          console.warn('⚠️ WebSocket error:', error)
        }
      }

      websocket.onclose = (event) => {
        if (!isClosed) {
          console.log('❌ WebSocket CLOSED')
          setWs(null)
        }
      }

      setWs(websocket)
    } catch (error) {
      console.error('Failed to create WebSocket:', error)
    }

    return () => {
      isClosed = true
      if (websocket && websocket.readyState === WebSocket.OPEN) {
        console.log('🧹 Cleaning up WebSocket connection')
        websocket.close()
      }
    }
  }, [lectureId, isPresentationMode])

  const playNotificationSound = () => {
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

  // 자막 자동 스크롤 - 기본 모드에서 최신 내용 표시
  useEffect(() => {
    if (captionScrollRef.current && !isCaptionExpanded && recentTranscriptions.length > 0) {
      // 기본 모드에서는 마지막으로 스크롤 (최신 내용 표시)
      captionScrollRef.current.scrollTop = captionScrollRef.current.scrollHeight
    }
  }, [recentTranscriptions, isCaptionExpanded])

  // Load all questions from API
  const loadQuestions = useCallback(async () => {
    if (!lectureId) return
    try {
      const questions = await getLectureQuestions(lectureId)
      setAllQuestions(questions)
      const filteredCount = questions.filter(q => q.question.is_filtered).length
      console.log(`📊 Loaded ${questions.length} questions, ${filteredCount} need professor attention`)
      console.log('Questions data:', questions)
    } catch (error) {
      console.error('Error loading questions:', error)
    }
  }, [lectureId])

  // Load existing lecture by ID
  const loadLectureById = async () => {
    const id = parseInt(manualLectureId)
    if (isNaN(id) || id <= 0) {
      alert('Please enter a valid lecture ID (positive number)')
      return
    }

    try {
      console.log(`📖 Loading lecture ${id}...`)
      
      // If loading demo lecture (999), activate it automatically
      if (id === 999) {
        try {
          const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'
          await axios.post(`${API_URL}/api/lectures/demo/activate`)
          console.log('🔥 Demo lecture activated (status -> ACTIVE)')
        } catch (error) {
          console.warn('Could not activate demo lecture:', error)
        }
      }
      
      // Load transcriptions from DB (for pre-recorded lectures like demo)
      const transcriptions = await getTranscriptions(id)
      console.log(`📝 Loaded ${transcriptions.length} transcriptions`)
      
      // Convert to the format used by state
      const formattedTranscriptions = transcriptions.map(t => ({
        id: t.id,
        text: t.text,
        start_time: t.start_time,
        end_time: t.end_time
      }))
      
      setLectureId(id)
      setLectureTitle(`Lecture ${id}`)
      setIsPresentationMode(true)
      setRecentTranscriptions(formattedTranscriptions)
      setAllQuestions([])
      
      console.log(`✅ Loaded lecture ${id} with ${transcriptions.length} transcriptions`)
    } catch (error) {
      console.error('Error loading lecture:', error)
      alert(`Failed to load lecture ${id}: ${error.message}`)
    }
  }

  // Load questions when lecture starts or lectureId changes
  useEffect(() => {
    if (lectureId && isPresentationMode) {
      loadQuestions()
    }
  }, [lectureId, isPresentationMode, loadQuestions])

  // Calculate filtered questions count
  const filteredQuestionsCount = useMemo(() => {
    const count = allQuestions.filter(q => q.question && q.question.is_filtered).length
    console.log('🔍 Filtered questions count:', count, 'Total:', allQuestions.length)
    return count
  }, [allQuestions])

  const handleSlideNavigation = (direction) => {
    if (direction === 'next' && currentSlide < totalSlides) {
      const nextSlide = currentSlide + 1
      setCurrentSlide(nextSlide)
      
      // Try to trigger navigation in DocViewer
      setTimeout(() => {
        if (docViewerRef.current) {
          const container = docViewerRef.current
          
          // Method 1: Try PDF.js API
          try {
            if (window.PDFViewerApplication) {
              window.PDFViewerApplication.page = nextSlide
              console.log('📄 Navigated to page via PDF.js:', nextSlide)
              return
            }
          } catch (e) {
            console.log('Could not use PDF.js API:', e)
          }
          
          // Method 2: Find and click next button in DocViewer
          // Try specific ID first (from actual DocViewer)
          const nextButtonById = container.querySelector('#pdf-pagination-next')
          if (nextButtonById) {
            console.log('📄 Found next button by ID: pdf-pagination-next')
            nextButtonById.click()
            return
          }
          
          // Try various selectors for next button
          const nextButtonSelectors = [
            'button#pdf-pagination-next',
            'button[aria-label*="next" i]',
            'button[title*="next" i]',
            'button[aria-label*=">" i]',
            'button[title*=">" i]',
            'button:has(svg[class*="chevron-right"])',
            'button:has(svg[class*="arrow-right"])',
            '[role="button"][aria-label*="next" i]',
            'a[aria-label*="next" i]'
          ]
          
          for (const selector of nextButtonSelectors) {
            try {
              const nextButton = container.querySelector(selector)
              if (nextButton) {
                console.log('📄 Found next button:', selector)
                nextButton.click()
                return
              }
            } catch (e) {
              // Selector might not be supported
            }
          }
          
          // Method 3: Find all buttons and check their text/aria-label
          const allButtons = container.querySelectorAll('button, [role="button"], a[href]')
          for (const btn of allButtons) {
            const text = (btn.textContent || btn.innerText || '').toLowerCase()
            const ariaLabel = (btn.getAttribute('aria-label') || '').toLowerCase()
            const title = (btn.getAttribute('title') || '').toLowerCase()
            
            if (text.includes('next') || ariaLabel.includes('next') || title.includes('next') ||
                text.includes('>') || ariaLabel.includes('>') || title.includes('>')) {
              console.log('📄 Found next button by text:', text || ariaLabel || title)
              btn.click()
              return
            }
          }
          
          // Method 4: Try keyboard navigation
          const event = new KeyboardEvent('keydown', { 
            key: 'ArrowRight', 
            code: 'ArrowRight',
            bubbles: true,
            cancelable: true
          })
          container.dispatchEvent(event)
          console.log('📄 Tried keyboard navigation (ArrowRight)')
        }
      }, 100)
    } else if (direction === 'prev' && currentSlide > 1) {
      const prevSlide = currentSlide - 1
      setCurrentSlide(prevSlide)
      
      // Try to trigger navigation in DocViewer
      setTimeout(() => {
        if (docViewerRef.current) {
          const container = docViewerRef.current
          
          // Method 1: Try PDF.js API
          try {
            if (window.PDFViewerApplication) {
              window.PDFViewerApplication.page = prevSlide
              console.log('📄 Navigated to page via PDF.js:', prevSlide)
              return
            }
          } catch (e) {
            console.log('Could not use PDF.js API:', e)
          }
          
          // Method 2: Find and click prev button in DocViewer
          // Try specific ID first (from actual DocViewer)
          const prevButtonById = container.querySelector('#pdf-pagination-prev')
          if (prevButtonById) {
            console.log('📄 Found prev button by ID: pdf-pagination-prev')
            prevButtonById.click()
            return
          }
          
          const prevButtonSelectors = [
            'button#pdf-pagination-prev',
            'button[aria-label*="prev" i]',
            'button[title*="prev" i]',
            'button[aria-label*="<" i]',
            'button[title*="<" i]',
            'button:has(svg[class*="chevron-left"])',
            'button:has(svg[class*="arrow-left"])',
            '[role="button"][aria-label*="prev" i]',
            'a[aria-label*="prev" i]'
          ]
          
          for (const selector of prevButtonSelectors) {
            try {
              const prevButton = container.querySelector(selector)
              if (prevButton) {
                console.log('📄 Found prev button:', selector)
                prevButton.click()
                return
              }
            } catch (e) {
              // Selector might not be supported
            }
          }
          
          // Method 3: Find all buttons and check their text/aria-label
          const allButtons = container.querySelectorAll('button, [role="button"], a[href]')
          for (const btn of allButtons) {
            const text = (btn.textContent || btn.innerText || '').toLowerCase()
            const ariaLabel = (btn.getAttribute('aria-label') || '').toLowerCase()
            const title = (btn.getAttribute('title') || '').toLowerCase()
            
            if (text.includes('prev') || ariaLabel.includes('prev') || title.includes('prev') ||
                text.includes('<') || ariaLabel.includes('<') || title.includes('<') ||
                text.includes('back') || ariaLabel.includes('back') || title.includes('back')) {
              console.log('📄 Found prev button by text:', text || ariaLabel || title)
              btn.click()
              return
            }
          }
          
          // Method 4: Try keyboard navigation
          const event = new KeyboardEvent('keydown', { 
            key: 'ArrowLeft', 
            code: 'ArrowLeft',
            bubbles: true,
            cancelable: true
          })
          container.dispatchEvent(event)
          console.log('📄 Tried keyboard navigation (ArrowLeft)')
        }
      }, 100)
    }
  }

  // Get total pages from DocViewer's control bar (e.g., "Page 1/27")
  useEffect(() => {
    if (!documents.length) return
    
    console.log('📄 Checking for page count, documents:', documents.length)
    
    // Wait for DocViewer to fully render
    const checkPages = () => {
      const container = docViewerRef.current
      if (!container) {
        console.log('📄 DocViewer container not found yet')
        return
      }

      console.log('📄 Checking page count in container:', container)

      // Method 1: Try to get pages from PDF.js API
      try {
        if (window.PDFViewerApplication) {
          const totalPages = window.PDFViewerApplication.pagesCount || 
                            window.PDFViewerApplication.pdfDocument?.numPages
          if (totalPages && totalPages > 0) {
            console.log('📄 Total pages from PDF.js:', totalPages)
            setTotalSlides(totalPages)
            return
          } else {
            console.log('📄 PDF.js found but no page count yet:', {
              pagesCount: window.PDFViewerApplication.pagesCount,
              numPages: window.PDFViewerApplication.pdfDocument?.numPages
            })
          }
        } else {
          console.log('📄 PDF.js not found in window')
        }
      } catch (e) {
        console.log('Could not access PDF.js API:', e)
      }

      // Method 2: Parse page count from DocViewer's control bar text
      // Look for text like "Page 1/27" or "1 / 27" in the entire DocViewer
      // First, try to find the control bar/toolbar specifically
      const controlBars = container.querySelectorAll('header, [role="toolbar"], [class*="toolbar"], [class*="header"], [class*="control"], [class*="navigation"], [class*="pagination"]')
        
        // Check control bars first (more likely to have page info)
        for (const controlBar of controlBars) {
          const text = controlBar.textContent || controlBar.innerText || ''
          // Match patterns like "Page 1/27", "1 / 27", "1/27", "Page 1 of 27"
          const patterns = [
            /page\s*(\d+)\s*\/\s*(\d+)/i,  // "Page 1/27"
            /(\d+)\s*\/\s*(\d+)/,          // "1 / 27" or "1/27"
            /page\s*(\d+)\s*of\s*(\d+)/i   // "Page 1 of 27"
          ]
          
          for (const pattern of patterns) {
            const match = text.match(pattern)
            if (match) {
              const currentPage = parseInt(match[1])
              const totalPages = parseInt(match[2])
              if (totalPages && totalPages > 0 && currentPage > 0) {
                console.log('📄 Found page info in control bar:', { currentPage, totalPages, text: text.trim().substring(0, 100), element: controlBar.tagName + (controlBar.className ? '.' + controlBar.className : '') })
                setTotalSlides(totalPages)
                // Also update current slide if it's different
                if (currentPage !== currentSlide && currentPage > 0) {
                  setCurrentSlide(currentPage)
                }
                return
              }
            }
          }
        }
        
        // If not found in control bars, search all elements
        const allTextElements = container.querySelectorAll('*')
        for (const el of allTextElements) {
          // Skip if already checked in control bars
          if (Array.from(controlBars).includes(el)) continue
          
          const text = el.textContent || el.innerText || ''
          // Only check elements that have short text (likely to be page indicators)
          if (text.length > 100) continue
          
          // Match patterns like "Page 1/27", "1 / 27", "1/27", "Page 1 of 27"
          const patterns = [
            /page\s*(\d+)\s*\/\s*(\d+)/i,  // "Page 1/27"
            /(\d+)\s*\/\s*(\d+)/,          // "1 / 27" or "1/27"
            /page\s*(\d+)\s*of\s*(\d+)/i   // "Page 1 of 27"
          ]
          
          for (const pattern of patterns) {
            const match = text.match(pattern)
            if (match) {
              const currentPage = parseInt(match[1])
              const totalPages = parseInt(match[2])
              if (totalPages && totalPages > 0 && currentPage > 0) {
                console.log('📄 Found page info:', { currentPage, totalPages, text: text.trim(), element: el.tagName + (el.className ? '.' + el.className : '') })
                setTotalSlides(totalPages)
                // Also update current slide if it's different
                if (currentPage !== currentSlide && currentPage > 0) {
                  setCurrentSlide(currentPage)
                }
                return
              }
            }
          }
        }

      // Method 3: Try to find page count in specific DocViewer control elements
      // DocViewer usually has a header or toolbar with page info
      const headerElements = container.querySelectorAll('header, [role="toolbar"], [class*="toolbar"], [class*="header"], [class*="control"]')
      for (const header of headerElements) {
        const text = header.textContent || header.innerText || ''
        const match = text.match(/(\d+)\s*\/\s*(\d+)|page\s*(\d+)\s*\/\s*(\d+)/i)
        if (match) {
          const total = parseInt(match[2] || match[4])
          if (total && total > 0) {
            console.log('📄 Total pages from header/toolbar:', total)
            setTotalSlides(total)
            return
          }
        }
      }

      // Method 4: Try to count page elements
      const pageElements = container.querySelectorAll('[data-page-number], [class*="page-"], canvas')
      if (pageElements.length > 0) {
        const pageCount = pageElements.length
        if (pageCount > 0 && pageCount !== totalSlides) {
          console.log('📄 Total pages from element count:', pageCount)
          setTotalSlides(pageCount)
        }
      }
    }

    // Check multiple times to catch the page info when DocViewer fully renders
    checkPages()
    const timeouts = [
      setTimeout(checkPages, 500),
      setTimeout(checkPages, 1000),
      setTimeout(checkPages, 2000),
      setTimeout(checkPages, 3000),
      setTimeout(checkPages, 4000),
      setTimeout(checkPages, 5000)
    ]

    return () => {
      timeouts.forEach(timeout => clearTimeout(timeout))
    }
  }, [documents]) // Remove currentSlide from dependencies to avoid infinite loop

  // Navigate to specific page when currentSlide changes (for presentation mode)
  useEffect(() => {
    if (docViewerRef.current && currentSlide > 0 && isPresentationMode) {
      console.log('📄 Attempting to navigate to page:', currentSlide)
      // Wait for DocViewer to render
      setTimeout(() => {
        const container = docViewerRef.current
        if (!container) return
        
        // Method 1: Try PDF.js API
        try {
          if (window.PDFViewerApplication) {
            const currentPage = window.PDFViewerApplication.page || 1
            if (currentPage !== currentSlide) {
              window.PDFViewerApplication.page = currentSlide
              console.log('📄 Navigated to page via PDF.js API:', currentSlide)
              return
            }
          }
        } catch (e) {
          console.log('Could not access PDF.js API:', e)
        }
        
        // Method 2: Find page input field and set it
        const pageInput = container.querySelector('input[type="number"], input[aria-label*="page" i], input[name*="page" i]')
        if (pageInput) {
          pageInput.value = currentSlide
          pageInput.dispatchEvent(new Event('change', { bubbles: true }))
          pageInput.dispatchEvent(new Event('input', { bubbles: true }))
          console.log('📄 Set page via input field:', currentSlide)
        }
        
        // Method 3: Try to find and click navigation buttons multiple times
        // Calculate how many clicks needed
        const currentPageInViewer = window.PDFViewerApplication?.page || 1
        const clicksNeeded = currentSlide - currentPageInViewer
        
        if (clicksNeeded > 0) {
          // Need to click next button - try ID first
          const nextButton = container.querySelector('#pdf-pagination-next') ||
                            container.querySelector('button[aria-label*="next" i], button[title*="next" i], button[aria-label*=">"]')
          if (nextButton) {
            for (let i = 0; i < clicksNeeded; i++) {
              setTimeout(() => nextButton.click(), i * 100)
            }
            console.log('📄 Clicking next button', clicksNeeded, 'times')
          }
        } else if (clicksNeeded < 0) {
          // Need to click prev button - try ID first
          const prevButton = container.querySelector('#pdf-pagination-prev') ||
                            container.querySelector('button[aria-label*="prev" i], button[title*="prev" i], button[aria-label*="<"]')
          if (prevButton) {
            for (let i = 0; i < Math.abs(clicksNeeded); i++) {
              setTimeout(() => prevButton.click(), i * 100)
            }
            console.log('📄 Clicking prev button', Math.abs(clicksNeeded), 'times')
          }
        }
      }, 200) // Wait for DocViewer to fully render
    }
  }, [currentSlide, isPresentationMode])

  const resetBlobUrl = () => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current)
      blobUrlRef.current = null
    }
  }

  const setViewerDocument = ({ uri, fileType, name, isBlob = false }) => {
    setDocuments([
      {
        uri,
        fileType,
        fileName: name
      }
    ])
    setIsBlobDocument(isBlob) // Store isBlob state

    if (!isBlob) {
      resetBlobUrl()
    }
  }

  const currentDoc = documents[0]

  // Create documents with page parameter for PDF navigation
  const documentsWithPage = useMemo(() => {
    if (!documents.length) return documents
    const doc = documents[0]
    if (doc.fileType === 'pdf' && doc.uri) {
      try {
        // For blob URLs, we can't modify them, so we'll use a different approach
        // Instead, we'll use the activeDocument prop if available
        const updatedDoc = { ...doc }
        // Add page number as a hash or query param if possible
        if (doc.uri.startsWith('blob:')) {
          // For blob URLs, we need to use a different method
          // DocViewer should handle page navigation internally
          return documents
        } else {
          // For regular URLs, we can append page parameter
          const url = new URL(doc.uri)
          url.searchParams.set('page', currentSlide.toString())
          updatedDoc.uri = url.toString()
          return [updatedDoc]
        }
      } catch (e) {
        // If URL parsing fails, return original documents
        return documents
      }
    }
    return documents
  }, [documents, currentSlide])

  // Memoize DocViewer to prevent unnecessary re-renders when recording state changes
  const presentationDocViewer = useMemo(() => {
    if (!documents.length) return null
    return (
      <div ref={docViewerRef} className="w-full h-full">
        <DocViewer
          key={`presentation-${lectureId}-${documents[0]?.uri}-${currentSlide}`}
          documents={documentsWithPage}
          pluginRenderers={DocViewerRenderers}
          className="w-full h-full"
          config={{
            header: {
              disableHeader: true
            },
            pdfZoom: {
              defaultZoom: 1.1,
              zoomJump: 0.2
            }
          }}
          style={{
            width: '100%',
            height: '100%'
          }}
          onDocumentChange={(document) => {
            // Track document changes and update total slides if available
            console.log('📄 Document changed:', document)
            if (document?.numPages) {
              console.log('📄 Total pages from onDocumentChange:', document.numPages)
              setTotalSlides(document.numPages)
            } else if (document?.pages) {
              const pageCount = Array.isArray(document.pages) ? document.pages.length : document.pages
              if (pageCount > 0) {
                console.log('📄 Total pages from document.pages:', pageCount)
                setTotalSlides(pageCount)
              }
            }
          }}
          onDocumentLoad={(document) => {
            console.log('📄 Document loaded:', document)
            // Trigger page count check when document loads
            setTimeout(() => {
              if (docViewerRef.current) {
                const container = docViewerRef.current
                // Try PDF.js API
                if (window.PDFViewerApplication) {
                  const totalPages = window.PDFViewerApplication.pagesCount || 
                                    window.PDFViewerApplication.pdfDocument?.numPages
                  if (totalPages && totalPages > 0) {
                    console.log('📄 Total pages from PDF.js (onDocumentLoad):', totalPages)
                    setTotalSlides(totalPages)
                  }
                }
                // Try to find page info in DOM
                const allElements = container.querySelectorAll('*')
                for (const el of allElements) {
                  const text = el.textContent || el.innerText || ''
                  if (text.length > 100) continue
                  const match = text.match(/(\d+)\s*\/\s*(\d+)|page\s*(\d+)\s*\/\s*(\d+)/i)
                  if (match) {
                    const total = parseInt(match[2] || match[4])
                    if (total && total > 0) {
                      console.log('📄 Total pages from DOM (onDocumentLoad):', total, 'text:', text.trim().substring(0, 50))
                      setTotalSlides(total)
                      break
                    }
                  }
                }
              }
            }, 1000)
          }}
        />
      </div>
    )
  }, [documentsWithPage, lectureId, currentSlide])

  const enterFullscreenIfPossible = useCallback(async () => {
    try {
      const container = presentationContainerRef.current
      if (container && container.requestFullscreen) {
        await container.requestFullscreen()
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen()
      }
    } catch (error) {
      console.warn('Unable to enter fullscreen mode:', error)
    }
  }, [])

  const handleStartLecture = async () => {
    if (!currentDoc) {
      setErrorMessage('Please upload a document before starting the lecture mode.')
      return
    }

    setErrorMessage('')

    // 강의 시작
    try {
      const title = lectureTitle.trim() || `Lecture - ${selectedFileMeta?.name || 'Untitled'}`
      
      // If PDF URL is provided, include it in materials for automatic extraction
      const materials = inputUrl && inputUrl.trim() && inputUrl.toLowerCase().endsWith('.pdf') 
        ? inputUrl.trim() 
        : null
      
      const lecture = await startLecture({
        professor_id: 'prof_001',
        title: title,
        description: `Lecture notes: ${selectedFileMeta?.name || 'No file'}`,
        materials: materials
      })

      setLectureId(lecture.id)
      setLectureTitle(lecture.title)
      setIsPresentationMode(true)
      await enterFullscreenIfPossible()

      // If a PDF file was selected (not URL), upload it for text extraction
      if (selectedFileMeta && selectedFileMeta.type === 'pdf' && isBlobDocument && uploadedFileRef.current) {
        console.log('📄 Uploading PDF for text extraction...', {
          lectureId: lecture.id,
          fileName: selectedFileMeta.name,
          hasFile: !!uploadedFileRef.current
        })
        setUploadingPDF(true)
        try {
          const result = await uploadPDF(lecture.id, uploadedFileRef.current)
          console.log('✅ PDF uploaded and text extracted:', result)
        } catch (error) {
          console.error('❌ Error uploading PDF:', error)
          setErrorMessage('Failed to extract text from PDF. The file will still be displayed, but text extraction failed.')
        } finally {
          setUploadingPDF(false)
        }
      } else {
        console.log('📄 PDF upload skipped:', {
          hasSelectedFileMeta: !!selectedFileMeta,
          fileType: selectedFileMeta?.type,
          isBlob: isBlobDocument,
          hasFileRef: !!uploadedFileRef.current
        })
      }

      // // ============================================
      // // 🧪 TEST: 하드코딩된 테스트용 알림 추가
      // // ============================================
      // // 이 알림은 기능 테스트를 위한 것입니다.
      // // 실제 사용 시에는 이 코드를 제거하거나 주석 처리하세요.
      // // ============================================
      // setTimeout(() => {
      //   const testNotification = {
      //     id: 'test-notification-' + Date.now(),
      //     studentName: 'Alex T.',
      //     question: 'Can you explain why the Calvin cycle is also called the light-independent reaction if it relies on products from the light-dependent reactions?',
      //     isNew: true,
      //     isFiltered: true, // 중요 질문으로 표시
      //     timeAgo: 120, // 2분 전
      //     slideNumber: 5
      //   }
      //   setStudentNotifications(prev => [testNotification, ...prev])
      //   console.log('🧪 TEST: 테스트 알림이 추가되었습니다:', testNotification)
      // }, 2000) // 2초 후에 알림 표시
      // // ============================================
    } catch (error) {
      console.error('Error starting lecture:', error)
      setErrorMessage('Failed to start lecture. Please try again.')
    }
  }

  const handleExitPresentation = async () => {
    setIsPresentationMode(false)
    setIsRecording(false)
    setRecordingTime(0)
    // WebSocket은 useEffect cleanup에서 자동으로 닫힘
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen()
      }
    } catch (error) {
      console.warn('Unable to exit fullscreen mode:', error)
    }
  }

  const handleToggleRecording = () => {
    if (!lectureId) {
      setErrorMessage('Please start the lecture first.')
      return
    }
    const willStartRecording = !isRecording
    setIsRecording(prev => !prev)
    if (willStartRecording) {
      setRecordingTime(0)
      setRecentTranscriptions([]) // 녹음 시작 시 자막 초기화
    }
  }

  const handleQuestionClick = (notification) => {
    // Open the sidebar to show all questions
    setShowQuestionsSidebar(true)
    // Mark notification as read
    setStudentNotifications(prev =>
      prev.map(n => n.id === notification.id ? { ...n, isNew: false } : n)
    )
  }

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return

    const extension = normalizeExtension(getExtensionFromName(file.name))
    if (!SUPPORTED_EXTENSIONS.includes(extension)) {
      setErrorMessage('Unsupported file type. Please upload a PDF or PPTX file.')
      return
    }

    resetBlobUrl()
    const blobUrl = URL.createObjectURL(file)
    blobUrlRef.current = blobUrl

    setViewerDocument({
      uri: blobUrl,
      fileType: extension,
      name: file.name,
      isBlob: true
    })

    setSelectedFileMeta({
      name: file.name,
      size: file.size,
      type: extension
    })
    setErrorMessage('')
    setInputUrl('')

    // Store file reference for later upload when lecture starts
    if (extension === 'pdf') {
      uploadedFileRef.current = file
    }

    // If lecture is active and file is PDF, upload to backend for text extraction
    if (lectureId && extension === 'pdf') {
      setUploadingPDF(true)
      try {
        const result = await uploadPDF(lectureId, file)
        console.log('✅ PDF uploaded and text extracted:', result)
        setErrorMessage('') // Clear any previous errors
        // Success message could be shown here if needed
      } catch (error) {
        console.error('Error uploading PDF:', error)
        setErrorMessage('Failed to extract text from PDF. The file will still be displayed, but text extraction failed.')
      } finally {
        setUploadingPDF(false)
      }
    }
  }

  const handleUrlSubmit = (event) => {
    event.preventDefault()
    if (!inputUrl.trim()) {
      setErrorMessage('Please enter a file URL to load.')
      return
    }

    try {
      const parsedUrl = new URL(inputUrl.trim())
      const extension = normalizeExtension(getExtensionFromName(parsedUrl.pathname))

      if (!SUPPORTED_EXTENSIONS.includes(extension)) {
        setErrorMessage('Unsupported URL format. Please provide a link that ends with .pdf or .pptx.')
        return
      }

      setViewerDocument({
        uri: parsedUrl.toString(),
        fileType: extension,
        name: parsedUrl.pathname.split('/').pop() || `lecture-note.${extension}`
      })

      setSelectedFileMeta({
        name: parsedUrl.pathname.split('/').pop() || `lecture-note.${extension}`,
        size: null,
        type: extension
      })
      setErrorMessage('')
    } catch (error) {
      console.error('Invalid URL provided:', error)
      setErrorMessage('The URL appears to be invalid. Please check and try again.')
    }
  }

  const clearSelection = () => {
    resetBlobUrl()
    setDocuments([])
    setSelectedFileMeta(null)
    setIsBlobDocument(false)
    uploadedFileRef.current = null
    setErrorMessage('')
  }

  if (isPresentationMode && currentDoc) {
    return (
      <div
        ref={presentationContainerRef}
        className="bg-black text-white h-screen w-screen fixed inset-0 overflow-hidden"
        style={{ zIndex: 999 }}
      >
        {/* Top Left Buttons */}
        <div className="absolute top-1 left-3 z-50 flex items-center space-x-3">
          {/* Finish Lecture Button */}
          <button
            onClick={async () => {
              // 전체 화면 해제
              try {
                if (document.fullscreenElement && document.exitFullscreen) {
                  await document.exitFullscreen()
                }
              } catch (error) {
                console.warn('Unable to exit fullscreen mode:', error)
              }
              // 프레젠테이션 모드 종료
              setIsPresentationMode(false)
              setIsRecording(false)
              setRecordingTime(0)
              // Lecture Analysis로 이동
              if (onFinishLecture) {
                onFinishLecture()
              }
            }}
            className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-full shadow-lg hover:shadow-xl transition-all font-medium flex items-center space-x-2"
          >
            <span>Finish Lecture</span>
          </button>
          {/* Exit Button */}
          <button
            onClick={handleExitPresentation}
            className="px-4 py-2 bg-white/90 text-slate-900 rounded-full shadow hover:bg-white transition-colors"
          >
            <div className="flex items-center space-x-2 text-sm font-medium">
              <X className="w-4 h-4" />
              <span>Exit Presentation</span>
            </div>
          </button>
        </div>

        {/* Main Content Area */}
        <div className="w-full h-full absolute inset-0" style={{ zIndex: 1 }}>
          <div ref={docViewerRef} className="w-full h-full overflow-hidden" style={{ backgroundColor: 'white' }}>
            {presentationDocViewer}
          </div>
        </div>

        {/* Bottom Overlay UI */}
        <div className="absolute bottom-0 left-0 right-0 z-50 pointer-events-none">
          <div className="flex items-end justify-between px-6 pb-6">
            {/* Left: Recording Indicator + Live Caption */}
            {/* ============================================ */}
            {/* 📍 정렬 수정 영역: 녹음 버튼과 자막 창의 정렬을 조정하려면 아래를 수정하세요 */}
            {/* - items-start: 녹음 버튼과 자막 창의 왼쪽 정렬 (기본값) */}
            {/* - items-center: 중앙 정렬로 변경하려면 items-center로 변경 */}
            {/* - space-y-2: 녹음 버튼과 자막 창 사이의 간격 (숫자를 변경하여 간격 조정, 예: space-y-3, space-y-4) */}
            {/* ============================================ */}
            <div className="flex flex-col items-start space-y-2 pointer-events-auto" style={{ zIndex: 10001 }}>
              {/* 녹음 버튼과 타이머 */}
              <div className="flex items-center space-x-3">
                <button
                  onClick={handleToggleRecording}
                  className={`w-14 h-14 rounded-full flex items-center justify-center transition-all ${isRecording
                    ? 'bg-red-600 hover:bg-red-700 shadow-lg shadow-red-500/50'
                    : 'bg-gray-700 hover:bg-gray-600'
                    }`}
                >
                  <div className={`w-4 h-4 rounded-full ${isRecording ? 'bg-white' : 'bg-gray-400'}`} />
                </button>
                {isRecording && (
                  <span className="text-white text-lg font-mono font-medium">
                    {formatTime(recordingTime)}
                  </span>
                )}
              </div>
              {/* 실시간 자막 - lectureId가 있으면 항상 표시 */}
              {lectureId && (
                <>
                  {isCaptionVisible ? (
                    // ============================================
                    // 📍 자막 창 크기 및 스타일 수정 영역
                    // - width: 접힌 상태(500px) / 펼친 상태(800px) 너비 조정
                    // - minHeight/maxHeight: 접힌 상태 높이 (60px = 약 2줄)
                    // - height (펼친 상태): 펼친 상태의 고정 높이 (400px)
                    // ============================================
                    <div
                      className="bg-black/50 backdrop-blur-sm rounded-lg px-4 py-3 relative"
                      style={{
                        // ============================================
                        // 📍 자막 창 너비 설정
                        // 접힌 상태: 500px, 펼친 상태: 800px
                        // 이 값을 변경하여 자막 창의 너비를 조정할 수 있습니다.
                        // ============================================
                        width: isCaptionExpanded ? '800px' : '500px',
                        // ============================================
                        // 📍 자막 창 높이 설정
                        // 접힌 상태: 60px (약 2줄 표시)
                        // 펼친 상태: 400px 고정 높이
                        // 이 값을 변경하여 자막 창의 높이를 조정할 수 있습니다.
                        // ============================================
                        minHeight: isCaptionExpanded ? '400px' : '60px',
                        height: isCaptionExpanded ? '400px' : '60px', // 펼친 상태에서 고정 높이 400px
                        maxHeight: isCaptionExpanded ? '400px' : '60px', // 펼친 상태에서 고정 높이 400px
                        overflow: 'hidden',
                        zIndex: 9999, // 자막 창 자체의 z-index를 높여 슬라이드 네비게이션 위에 표시
                        position: 'relative' // stacking context 생성
                      }}
                    >
                      {/* 헤더 버튼들 */}
                      <div className="absolute top-2 right-2 flex items-center space-x-1" style={{ zIndex: 10000 }}>
                        {/* 확장 버튼 */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            setIsCaptionExpanded(!isCaptionExpanded)
                          }}
                          className="p-1.5 hover:bg-white/20 rounded transition-colors"
                          title={isCaptionExpanded ? '축소' : '확장'}
                        >
                          {isCaptionExpanded ? (
                            <Minimize2 className="w-3.5 h-3.5 text-white" />
                          ) : (
                            <Maximize className="w-3.5 h-3.5 text-white" />
                          )}
                        </button>
                        {/* 닫기 버튼 */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            setIsCaptionVisible(false)
                          }}
                          className="p-1.5 hover:bg-white/20 rounded transition-colors"
                          title="닫기"
                        >
                          <X className="w-3.5 h-3.5 text-white" />
                        </button>
                      </div>
                      {/* 자막 텍스트 - 스크롤 가능한 컨테이너 */}
                      {/* ============================================ */}
                      {/* 📍 자막 텍스트 영역 높이 설정 */}
                      {/* - 접힌 상태: 54px (버튼 영역 제외한 텍스트 영역) */}
                      {/* - 펼친 상태: 380px (400px 전체 높이에서 버튼 영역 제외) */}
                      {/* 이 값을 변경하여 텍스트 영역의 높이를 조정할 수 있습니다. */}
                      {/* ============================================ */}
                      <div
                        ref={captionScrollRef}
                        className="overflow-y-auto pr-8 pb-3 custom-scrollbar"
                        style={{
                          maxHeight: isCaptionExpanded ? '380px' : '54px', // 접힌: 54px, 펼친: 380px (400px - 버튼 영역)
                          height: isCaptionExpanded ? '380px' : '54px', // 펼친 상태에서 고정 높이
                          scrollBehavior: 'smooth',
                          paddingTop: '0.75rem', // 위쪽과 동일한 padding (py-3 = 0.75rem)
                          zIndex: 999,
                        }}
                      >
                        <p className="text-white text-sm leading-relaxed">
                          {recentTranscriptions.length > 0
                            ? recentTranscriptions.map(t => t.text).join(' ')
                            : <span className="text-gray-400 italic">자막이 여기에 표시됩니다...</span>
                          }
                        </p>
                      </div>
                    </div>
                  ) : (
                    // 자막이 닫혔을 때 작은 버튼으로 표시
                    <button
                      onClick={() => setIsCaptionVisible(true)}
                      className="bg-black/50 hover:bg-black/60 backdrop-blur-sm rounded-lg px-3 py-2 text-white text-xs font-medium transition-colors flex items-center space-x-1"
                      title="자막 보기"
                    >
                      <MessageCircle className="w-3 h-3" />
                      <span>자막</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Bottom Center: Slide Navigation */}
          <div className="absolute bottom-6 left-1/2 transform -translate-x-1/2 z-30 pointer-events-none">
            <div className="flex items-center space-x-4 bg-gray-900/90 backdrop-blur-sm px-6 py-3 rounded-full pointer-events-auto shadow-2xl">
              <button
                onClick={() => handleSlideNavigation('prev')}
                disabled={currentSlide === 1}
                className={`p-2 rounded-full transition-colors ${currentSlide === 1
                  ? 'text-gray-500 cursor-not-allowed'
                  : 'text-white hover:bg-white/20'
                  }`}
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <span className="text-white text-base font-medium min-w-[120px] text-center">
                Slide {currentSlide} of {totalSlides}
              </span>
              <button
                onClick={() => handleSlideNavigation('next')}
                disabled={currentSlide === totalSlides}
                className={`p-2 rounded-full transition-colors ${currentSlide === totalSlides
                  ? 'text-gray-500 cursor-not-allowed'
                  : 'text-white hover:bg-white/20'
                  }`}
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* WhisperRecorder - 녹음 기능 (프레젠테이션 모드에서는 UI 숨김) */}
          {lectureId && (
            <WhisperRecorder
              lectureId={lectureId}
              isRecording={isRecording}
              onRecordingChange={setIsRecording}
              hideUI={true}
            />
          )}

          {/* Floating Questions Button - Bottom Right */}
          <div className="fixed bottom-6 right-6 z-[999] pointer-events-none">
            <button
              onClick={() => setShowQuestionsSidebar(true)}
              className={`pointer-events-auto bg-primary-500 hover:bg-primary-600 text-white rounded-full p-5 shadow-2xl transition-all hover:scale-110 focus:outline-none focus:ring-4 focus:ring-primary-400/50 ${filteredQuestionsCount > 0
                ? 'animate-bounce'
                : ''
                }`}
              title={`View all student questions${filteredQuestionsCount > 0 ? ` (${filteredQuestionsCount} need attention)` : ''}`}
            >
              <MessageCircle className="w-7 h-7" />
              {/* Debug info */}
              {filteredQuestionsCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-red-600 text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center border-2 border-white">
                  {filteredQuestionsCount}
                </span>
              )}
            </button>
          </div>

          {/* Questions Sidebar */}
          {showQuestionsSidebar && (
            <div className="fixed inset-0 z-[9999] flex items-center justify-end bg-black/30 backdrop-blur-sm"
              onClick={() => setShowQuestionsSidebar(false)}>
              <div
                className="bg-white h-full w-full max-w-xl shadow-2xl flex flex-col"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Header */}
                <div className="flex items-center justify-between p-6 border-b border-gray-200 bg-gradient-to-r from-primary-50 to-primary-100 relative z-10">
                  <div className="flex items-center space-x-3">
                    <MessageCircle className="w-6 h-6 text-primary-600" />
                    <h2 className="text-xl font-bold text-gray-900">Student Questions</h2>
                    <span className="px-2 py-1 bg-primary-500 text-white text-xs font-bold rounded-full">
                      {allQuestions.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      setShowQuestionsSidebar(false)
                    }}
                    className="text-gray-500 hover:text-gray-700 transition-colors p-2 rounded-lg hover:bg-gray-100 relative z-10"
                    style={{ pointerEvents: 'auto' }}
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Questions List */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {allQuestions.length === 0 ? (
                    <div className="text-center text-gray-500 py-12">
                      <MessageCircle className="w-12 h-12 mx-auto mb-3 text-gray-400" />
                      <p className="font-medium">No questions yet</p>
                      <p className="text-sm mt-1">
                        Questions from students will appear here
                      </p>
                    </div>
                  ) : (
                    allQuestions
                      .sort((a, b) => {
                        // Sort: is_filtered first, then by id descending
                        if (a.question.is_filtered !== b.question.is_filtered) {
                          return a.question.is_filtered ? -1 : 1
                        }
                        return b.question.id - a.question.id
                      })
                      .map((item) => (
                        <div
                          key={item.question.id}
                          className={`border rounded-lg p-4 transition-all ${item.question.is_filtered
                            ? 'border-red-400 bg-red-50 shadow-md'
                            : 'border-primary-200 bg-primary-50'
                            }`}
                        >
                          {/* Status Badge */}
                          <div className="flex items-center justify-start mb-3">
                            {item.question.is_filtered ? (
                              <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-bold bg-red-600 text-white shadow-sm">
                                <AlertTriangle className="w-3 h-3 mr-1" />
                                NEEDS PROFESSOR
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold bg-primary-500 text-white shadow-sm">
                                <Bot className="w-3 h-3 mr-1" />
                                AI ANSWERED
                              </span>
                            )}
                          </div>

                          {/* Context Summary */}
                          {item.question.context && (
                            <div className="mb-3 pb-3 border-b border-gray-300">
                              <p className="text-xs font-semibold text-gray-600 mb-1">CONTEXT:</p>
                              <p className="text-sm text-gray-700 italic">
                                {item.question.context}
                              </p>
                            </div>
                          )}

                          {/* Question Text */}
                          <div className="mb-3">
                            <p className="text-xs font-semibold text-gray-600 mb-1">QUESTION:</p>
                            <p className="text-base text-gray-900 leading-relaxed font-medium">
                              {item.question.question_text}
                            </p>
                          </div>

                          {/* AI Answer - 2 lines max with ellipsis */}
                          {item.answers && item.answers.length > 0 && (
                            <div className="mt-3 pt-3 border-t border-gray-300">
                              {item.answers
                                .filter(answer => answer.answer_type === 'llm')
                                .map((answer) => {
                                  // Truncate to 2 lines
                                  const maxLength = 120;
                                  const truncated = answer.answer_text.length > maxLength
                                    ? answer.answer_text.substring(0, maxLength).trim() + '...'
                                    : answer.answer_text;

                                  return (
                                    <div key={answer.id}>
                                      <p className="text-xs font-semibold text-gray-600 mb-1">AI'S ANSWER:</p>
                                      <p className="text-sm text-gray-800 leading-relaxed line-clamp-2">
                                        {truncated}
                                      </p>
                                    </div>
                                  );
                                })}
                            </div>
                          )}
                        </div>
                      ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 via-white to-primary-100">
      <header className="bg-white shadow-sm border-b">
        <div className="w-full px-8 py-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <div className="flex items-center justify-center w-12 h-12 rounded-full bg-primary-100 mr-4">
                <FileText className="w-6 h-6 text-primary-600" />
              </div>
              <div>
                <h1 className="text-3xl font-semibold text-slate-900">Lecture</h1>
                <p className="text-sm text-slate-500 mt-1">
                  Upload or link a PDF / PPTX file to present lecture notes alongside your session.
                </p>
              </div>
            </div>
            
            <div className="flex items-center space-x-3">
              {/* Manual Lecture Loader */}
              <div className="flex items-center space-x-2 bg-purple-50 px-4 py-3 rounded-lg border border-purple-200">
                <Sparkles className="w-4 h-4 text-purple-600" />
                <label className="text-sm font-medium text-purple-900 whitespace-nowrap">
                  Lecture ID:
                </label>
                <input
                  type="number"
                  value={manualLectureId}
                  onChange={(e) => setManualLectureId(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      loadLectureById()
                    }
                  }}
                  placeholder="999"
                  className="w-20 px-2 py-1 text-sm border border-purple-300 rounded focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                />
                <button
                  onClick={loadLectureById}
                  className="px-3 py-1 bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium rounded transition-colors"
                >
                  Load
                </button>
              </div>
              {onBack && (
                <button
                  onClick={onBack}
                  className="flex items-center space-x-2 px-4 py-2.5 border-2 border-gray-300 hover:border-gray-400 text-gray-700 hover:text-gray-900 rounded-lg transition-colors font-medium bg-transparent hover:bg-gray-50"
                >
                  <ArrowLeft className="w-5 h-5" />
                  <span>Back to Dashboard</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="w-full px-8 py-8">
        <div className="grid lg:grid-cols-[340px,1fr] gap-6">
          <div className="space-y-6">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
              <h2 className="text-lg font-semibold text-slate-900 mb-4">Add Lecture Notes</h2>

              <div className="space-y-5">
                <div>
                  <label className="text-sm font-medium text-slate-700 block mb-2">
                    Upload file
                  </label>
                  <label className="flex flex-col items-center justify-center w-full h-36 border-2 border-dashed border-slate-200 rounded-xl hover:border-primary-300 transition-colors cursor-pointer bg-slate-50">
                    <input
                      type="file"
                      accept=".pdf,.pptx,.ppt"
                      className="hidden"
                      onChange={handleFileChange}
                    />
                    <Upload className="w-8 h-8 text-primary-500 mb-2" />
                    <span className="text-sm font-medium text-slate-800 mb-1">
                      Drop file or browse
                    </span>
                    <span className="text-xs text-slate-500">
                      Supports PDF and PPTX (up to browser limits)
                    </span>
                  </label>
                </div>

                <div className="relative">
                  <form onSubmit={handleUrlSubmit} className="space-y-3">
                    <label className="text-sm font-medium text-slate-700 block">
                      Paste file URL
                    </label>
                    <div className="flex rounded-xl border border-slate-200 focus-within:border-primary-300 focus-within:ring-2 focus-within:ring-primary-100 overflow-hidden">
                      <div className="px-3 flex items-center bg-slate-50 border-r border-slate-200">
                        <LinkIcon className="w-4 h-4 text-slate-400" />
                      </div>
                      <input
                        type="url"
                        value={inputUrl}
                        onChange={(e) => setInputUrl(e.target.value)}
                        placeholder="https://example.com/lecture-notes.pdf"
                        className="flex-1 px-3 py-2 text-sm text-slate-800 outline-none"
                      />
                      <button
                        type="submit"
                        className="px-4 bg-primary-600 text-white text-sm font-medium hover:bg-primary-700 transition-colors"
                      >
                        Load
                      </button>
                    </div>
                  </form>
                </div>

                {errorMessage && (
                  <div className="flex items-start p-3 bg-rose-50 border border-rose-100 text-rose-700 rounded-lg text-sm">
                    <AlertCircle className="w-4 h-4 mr-2 mt-0.5 flex-shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <div className="bg-primary-50 border border-primary-100 rounded-xl p-4 text-xs text-primary-800">
                  <p className="font-medium text-primary-900 mb-1">Tips</p>
                  <ul className="list-disc list-inside space-y-1">
                    <li>For PPTX files hosted online, ensure the link is publicly accessible.</li>
                    <li>You can upload local PDF or PPTX files directly from your device.</li>
                    <li>Use browser fullscreen (F11) for larger viewing during lectures.</li>
                  </ul>
                </div>

                {uploadingPDF && (
                  <div className="flex items-center space-x-2 p-3 bg-blue-50 border border-blue-200 text-blue-700 rounded-lg text-sm">
                    <div className="animate-spin rounded-full h-4 w-4 border-2 border-blue-600 border-t-transparent"></div>
                    <span>Extracting text from PDF for LLM context...</span>
                  </div>
                )}

                {selectedFileMeta && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-medium text-slate-900">{selectedFileMeta.name}</p>
                        <p className="text-xs text-slate-500 uppercase tracking-wide mt-1">
                          {selectedFileMeta.type.toUpperCase()} {selectedFileMeta.size ? `• ${formatBytes(selectedFileMeta.size)}` : ''}
                          {selectedFileMeta.type === 'pdf' && lectureId && !uploadingPDF && (
                            <span className="ml-2 text-green-600">• Text extracted for LLM</span>
                          )}
                        </p>
                      </div>
                      <button
                        onClick={clearSelection}
                        className="text-xs font-medium text-primary-600 hover:text-primary-700"
                      >
                        Clear
                      </button>
                    </div>

                    {!lectureId && (
                      <div className="mt-4">
                        <label className="block text-xs font-medium text-slate-700 mb-2">
                          Lecture Title (Optional)
                        </label>
                        <input
                          type="text"
                          value={lectureTitle}
                          onChange={(e) => setLectureTitle(e.target.value)}
                          placeholder={`Default: ${selectedFileMeta.name}`}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                        />
                      </div>
                    )}

                    <button
                      onClick={handleStartLecture}
                      className="mt-4 w-full inline-flex items-center justify-center px-4 py-4 bg-primary-600 text-white text-sm font-medium rounded-lg hover:bg-primary-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      disabled={!currentDoc}
                    >
                      <Maximize2 className="w-4 h-4 mr-2" />
                      Start Lecture
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 min-h-[480px] flex flex-col">
            {currentDoc ? (
              <div ref={docViewerRef} className="flex-1 rounded-2xl overflow-hidden">
                <DocViewer
                  key={`preview-${documents[0]?.uri}`}
                  documents={documents}
                  pluginRenderers={DocViewerRenderers}
                  className="flex-1 rounded-2xl overflow-hidden"
                  config={{
                    header: {
                      disableHeader: false,
                      disableFileName: false,
                      retainURLParams: true
                    },
                    pdfZoom: {
                      defaultZoom: 1.1,
                      zoomJump: 0.2
                    }
                  }}
                  onDocumentChange={(document) => {
                    console.log('📄 Preview Document changed:', document)
                    if (document?.numPages) {
                      console.log('📄 Total pages from preview onDocumentChange:', document.numPages)
                      setTotalSlides(document.numPages)
                    }
                  }}
                  onDocumentLoad={(document) => {
                    console.log('📄 Preview Document loaded:', document)
                    // Trigger page count check when document loads
                    setTimeout(() => {
                      if (docViewerRef.current) {
                        const container = docViewerRef.current
                        // Try PDF.js API
                        if (window.PDFViewerApplication) {
                          const totalPages = window.PDFViewerApplication.pagesCount || 
                                            window.PDFViewerApplication.pdfDocument?.numPages
                          if (totalPages && totalPages > 0) {
                            console.log('📄 Total pages from PDF.js (preview onDocumentLoad):', totalPages)
                            setTotalSlides(totalPages)
                          }
                        }
                        // Try to find page info in DOM
                        const allElements = container.querySelectorAll('*')
                        for (const el of allElements) {
                          const text = el.textContent || el.innerText || ''
                          if (text.length > 100) continue
                          const match = text.match(/(\d+)\s*\/\s*(\d+)|page\s*(\d+)\s*\/\s*(\d+)/i)
                          if (match) {
                            const total = parseInt(match[2] || match[4])
                            if (total && total > 0) {
                              console.log('📄 Total pages from DOM (preview onDocumentLoad):', total, 'text:', text.trim().substring(0, 50))
                              setTotalSlides(total)
                              break
                            }
                          }
                        }
                      }
                    }, 1000)
                  }}
                />
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center flex-1 text-center text-slate-500 p-12">
                <FileText className="w-12 h-12 text-slate-300 mb-4" />
                <h3 className="text-lg font-medium text-slate-800 mb-2">No lecture note selected</h3>
                <p className="text-sm">
                  Upload a PDF or PPTX file, or paste a public link to load your lecture notes here.
                </p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}

export default LectureNotesScreen

