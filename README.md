# Interactive Education System

A bidirectional education system that makes lectures more interactive through real-time transcription, AI-powered Q&A, and intelligent question filtering.

## 🎯 Features

### For Professors
- **Real-time Lecture Transcription**: Automatic speech-to-text using Whisper AI
- **Intelligent Question Filtering**: AI identifies important questions that need professor attention
- **Live Dashboard**: Monitor lecture flow, transcription, and student questions in real-time
- **Quick Response System**: Answer student questions directly through the interface

### For Students
- **Easy Question Submission**: Ask questions through the student web interface
- **Instant AI Answers**: Get immediate answers based on lecture context
- **No Lecture Disruption**: Questions don't interrupt the flow of the lecture
- **Professor Attention**: Important questions are flagged for professor review

### AI Features
- **Question Filtering**: GPT-4 evaluates question quality and relevance
- **Context-Aware Answers**: AI generates answers using recent lecture transcription
- **Duplicate Detection**: Prevents repetitive questions
- **Active Learning**: System encourages deeper engagement

## 🏗️ Architecture

```
┌─────────────┐      ┌──────────────┐      ┌─────────────┐
│  Professor  │◄────►│   FastAPI    │◄────►│   Student   │
│  Dashboard  │      │   Backend    │      │   Portal    │
│   (React)   │      │              │      │   (React)   │
└─────────────┘      └──────────────┘      └─────────────┘
                            │
                            ▼
                     ┌──────────────┐
                     │              │
                     │   Whisper    │
                     │   + GPT-4    │
                     │   + SQLite   │
                     │              │
                     └──────────────┘
```

## 🚀 Quick Start

### Prerequisites
- Python 3.9+
- Node.js 16+
- OpenAI API Key

### Backend Setup

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Set up environment variables
cp .env.example .env
# Edit .env and add your OPENAI_API_KEY

# Run the server
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Backend will be available at: http://localhost:8000
API documentation: http://localhost:8000/docs

### Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Start development server
npm run dev
```

Frontend will be available at: http://localhost:3000

## 📖 Usage Guide

### Starting a Lecture

1. Open the professor dashboard at http://localhost:3000
2. Enter lecture title and description
3. Click "Start Lecture"
4. The system will begin:
   - Recording audio from your microphone
   - Transcribing in real-time
   - Processing student questions

### During Lecture

- **Monitor Transcription**: View real-time transcription in the left panel
- **Review Questions**: Important questions appear highlighted in red
- **Answer Questions**: Click on a question and type your answer
- **See AI Responses**: AI automatically answers all questions

### Student Interaction

Students can ask questions through:
1. **Student Web Portal**: Access the student interface and enter the lecture ID
2. **Test Interface** (development): Use "Send Test Question" button in dashboard

### Ending a Lecture

1. Click "End Lecture" button
2. System will:
   - Stop recording and transcription
   - Generate lecture summary
   - Close active question session

## 🔧 Configuration

### Environment Variables

Backend (`.env`):
```env
DATABASE_URL=sqlite:///./education_system.db
OPENAI_API_KEY=your_openai_api_key_here
DEBUG=True
CORS_ORIGINS=http://localhost:3000,http://localhost:5173
```

### Whisper Model Selection

In `backend/app/services/whisper_service.py`, you can change the model:
```python
whisper_service = WhisperService(model_name="base")
```

Available models (speed vs accuracy):
- `tiny`: Fastest, least accurate
- `base`: Good balance (recommended)
- `small`: Better accuracy, slower
- `medium`: High accuracy, slow
- `large`: Best accuracy, very slow

### Language Configuration

Change transcription language in `whisper_service.py`:
```python
result = self.model.transcribe(
    audio_chunk,
    language="ko",  # Korean
    # language="en",  # English
    fp16=False
)
```

## 🧪 Testing

### Test Question Flow

1. Start a lecture in the dashboard
2. Click "Send Test Question" in the Question Feed
3. Enter a question like "What is machine learning?"
4. System will:
   - Create question record
   - Generate context from recent transcription
   - Filter question with GPT-4
   - Generate AI answer
   - Display in dashboard

### API Testing

Use the Swagger UI at http://localhost:8000/docs to test endpoints:
- POST `/api/lectures/start`
- POST `/api/webhooks/test-question`
- GET `/api/questions/lecture/{lecture_id}`

## 📁 Project Structure

```
sesachackaton/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── lectures.py      # Lecture endpoints
│   │   │   ├── questions.py     # Question endpoints
│   │   │   └── webhooks.py      # Student question webhooks
│   │   ├── models/
│   │   │   ├── lecture.py       # Lecture model
│   │   │   ├── transcription.py # Transcription model
│   │   │   ├── question.py      # Question model
│   │   │   └── answer.py        # Answer model
│   │   ├── services/
│   │   │   ├── whisper_service.py    # Whisper transcription
│   │   │   ├── openai_service.py     # GPT-4 processing
│   │   ├── config.py            # Configuration
│   │   ├── database.py          # Database setup
│   │   └── main.py              # FastAPI app
│   ├── requirements.txt
│   └── README.md
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── LectureControl.jsx    # Start/stop lecture
│   │   │   ├── TranscriptionView.jsx # Live transcription
│   │   │   └── QuestionFeed.jsx      # Questions display
│   │   ├── App.jsx              # Main app
│   │   ├── api.js               # API client
│   │   └── main.jsx             # Entry point
│   ├── package.json
│   └── README.md
└── README.md
```

## 🎓 MVP Limitations

This is an MVP (Minimum Viable Product) for hackathon demonstration:

- ✅ Single active lecture at a time
- ✅ SQLite database (easy setup)
- ✅ Local Whisper model (free)
- ✅ Basic authentication
- ❌ Multi-user/multi-class system
- ❌ Lecture recording playback
- ❌ Advanced analytics dashboard
- ❌ Student-facing web interface
- ❌ Mobile app

## 🚀 Future Enhancements

1. **Advanced Analytics**
   - Question heatmaps (which parts of lecture had most questions)
   - Student engagement metrics
   - Topic difficulty analysis

2. **Active Learning Features**
   - AI-generated quiz questions
   - Comprehension checks
   - Supplementary materials

3. **Post-Lecture**
   - Personalized lecture summaries
   - Recommended study materials
   - Community discussion forums

4. **Multi-Platform**
   - Mobile apps (iOS/Android)
   - LMS integration (Canvas, Blackboard)
   - Video conferencing integration (Zoom, Teams)

## 🤝 Contributing

This is a hackathon project. For improvements:
1. Test the system with real lectures
2. Gather feedback from professors and students
3. Improve AI prompt engineering for better filtering
4. Add more languages for transcription

## 📝 License

MIT License

## 🙏 Acknowledgments

- OpenAI Whisper for transcription
- OpenAI GPT-4 for intelligent Q&A
- FastAPI for backend framework
- React for frontend framework

## ⚠️ Notes

- Whisper model will download on first run (~75MB for base model)
- Requires microphone access for transcription
- OpenAI API usage incurs costs (monitor your usage)
- Test thoroughly before using in production lectures

