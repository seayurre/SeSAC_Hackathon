import axios from 'axios'

const API_BASE_URL = '/api'

// Lectures
export const startLecture = async (lectureData) => {
  const response = await axios.post(`${API_BASE_URL}/lectures/start`, lectureData)
  return response.data
}

export const stopLecture = async (lectureId) => {
  const response = await axios.post(`${API_BASE_URL}/lectures/${lectureId}/stop`)
  return response.data
}

export const getLecture = async (lectureId) => {
  const response = await axios.get(`${API_BASE_URL}/lectures/${lectureId}`)
  return response.data
}

export const getTranscriptions = async (lectureId) => {
  const response = await axios.get(`${API_BASE_URL}/lectures/${lectureId}/transcriptions`)
  return response.data
}

export const uploadPDF = async (lectureId, file) => {
  const formData = new FormData()
  formData.append('file', file)
  const response = await axios.post(`${API_BASE_URL}/lectures/${lectureId}/upload-pdf`, formData, {
    headers: {
      'Content-Type': 'multipart/form-data'
    }
  })
  return response.data
}

// Questions
export const getLectureQuestions = async (lectureId) => {
  const response = await axios.get(`${API_BASE_URL}/questions/lecture/${lectureId}`)
  return response.data
}

export const getFilteredQuestions = async (lectureId) => {
  const response = await axios.get(`${API_BASE_URL}/questions/lecture/${lectureId}/filtered`)
  return response.data
}

export const answerQuestion = async (questionId, answerText) => {
  const response = await axios.post(`${API_BASE_URL}/questions/${questionId}/answer`, {
    answer_text: answerText
  })
  return response.data
}

// Test endpoint
export const sendTestQuestion = async (questionText, studentName = 'Test Student') => {
  const response = await axios.post(`${API_BASE_URL}/webhooks/test-question`, null, {
    params: {
      question_text: questionText,
      student_name: studentName
    }
  })
  return response.data
}

// Student question submission (with JSON body)
export const submitStudentQuestion = async (lectureId, studentName, questionText) => {
  const response = await axios.post(`${API_BASE_URL}/webhooks/student-question`, {
    lecture_id: lectureId,
    student_name: studentName,
    question_text: questionText
  })
  return response.data
}

// Get student's questions and answers
export const getStudentQuestions = async (studentName, lectureId) => {
  const response = await axios.get(`${API_BASE_URL}/questions/student/${encodeURIComponent(studentName)}/lecture/${lectureId}`)
  return response.data
}

// Test WebSocket broadcast
export const testWebSocketBroadcast = async (lectureId) => {
  const response = await axios.post(`${API_BASE_URL}/webhooks/test-websocket/${lectureId}`)
  return response.data
}

// WebSocket connection
export const createWebSocket = (lectureId) => {
  // In development, connect directly to backend WebSocket
  const isDev = import.meta.env.DEV
  if (isDev) {
    return new WebSocket(`ws://localhost:8000/api/lectures/${lectureId}/ws`)
  }
  // In production, use same host
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  const wsUrl = `${protocol}//${window.location.host}/api/lectures/${lectureId}/ws`
  return new WebSocket(wsUrl)
}

