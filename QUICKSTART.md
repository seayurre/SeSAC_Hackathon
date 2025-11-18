# Quick Start Guide

## 🚀 5-Minute Setup

### Step 1: Setup (2 minutes)

**Windows:**
```bash
setup.bat
```

**Mac/Linux:**
```bash
chmod +x setup.sh
./setup.sh
```

### Step 2: Configure API Key (1 minute)

Edit `backend/.env`:
```env
OPENAI_API_KEY=sk-your-key-here
```

Get your key at: https://platform.openai.com/api-keys

### Step 3: Start Backend (1 minute)

**Windows:**
```bash
cd backend
venv\Scripts\activate
uvicorn app.main:app --reload
```

**Mac/Linux:**
```bash
cd backend
source venv/bin/activate
uvicorn app.main:app --reload
```

Keep this terminal open. Backend runs at: http://localhost:8000

### Step 4: Start Frontend (1 minute)

Open a NEW terminal:

```bash
cd frontend
npm run dev
```

Frontend runs at: http://localhost:3000

---

## ✅ Quick Test

1. Open http://localhost:3000
2. Enter lecture title: "Test Lecture"
3. Click "Start Lecture"
4. Click "Send Test Question"
5. Type: "What is machine learning?"
6. Click Send
7. Wait 3-5 seconds
8. See AI answer appear!

---

## 📚 Features

### What Works Out of the Box

✅ **Real-time Transcription**
- Automatically captures audio from microphone
- Transcribes using Whisper AI
- Displays in real-time (30-second chunks)

✅ **Intelligent Q&A**
- Students ask questions via test interface
- AI filters important questions (highlighted in red)
- AI generates instant answers using lecture context
- Professor can add manual answers

✅ **Live Dashboard**
- Left: Live transcription viewer
- Right: Question feed with filtering
- WebSocket for real-time updates

### What You Can Do

**As Professor:**
1. Start/stop lectures
2. See live transcription of your speech
3. View student questions in real-time
4. See which questions are important
5. Answer questions directly
6. Monitor lecture flow

**As Student (via Test Interface):**
1. Ask questions anytime
2. Get instant AI answers
3. See professor answers
4. No lecture disruption

---

## 🎯 Use Cases

### For Hackathon Demo

1. **Lecture Simulation**
   - Start lecture
   - Speak into microphone about any topic
   - Show real-time transcription
   
2. **Student Interaction**
   - Use "Send Test Question" to simulate students
   - Show AI filtering (good vs bad questions)
   - Show AI answers with context
   
3. **Professor Response**
   - Show highlighted important questions
   - Professor adds detailed answer
   - Demonstrate real-time updates

### For Real Classes

1. **During Lecture**
   - Professor starts lecture in dashboard
   - Students ask questions via student web portal
   - AI handles routine questions
   - Professor sees only important questions
   - No lecture interruption

2. **After Lecture**
   - Review all questions and answers
   - See transcription for lecture notes
   - Analyze which topics had most questions

---

## 🔧 Customization

### Change Transcription Language

Edit `backend/app/services/whisper_service.py` line 93:
```python
language="ko",  # Korean
# language="en",  # English
# language="ja",  # Japanese
# language="es",  # Spanish
```

### Change Whisper Model (Speed vs Accuracy)

Edit `backend/app/services/whisper_service.py` line 200:
```python
whisper_service = WhisperService(model_name="base")
```

Options:
- `"tiny"` - Fastest (39M params)
- `"base"` - Good balance (74M params) ⭐ Recommended
- `"small"` - Better accuracy (244M params)
- `"medium"` - High accuracy (769M params)
- `"large"` - Best accuracy (1550M params)

### Change AI Model

Edit `backend/app/services/openai_service.py` lines 42 and 81:
```python
model="gpt-4",  # Can change to "gpt-4-turbo" or "gpt-3.5-turbo"
```

---

## 💡 Tips

### Best Practices

1. **Good Microphone**: Use quality microphone for better transcription
2. **Quiet Room**: Background noise affects accuracy
3. **Clear Speech**: Speak clearly and at moderate pace
4. **Monitor API**: Watch OpenAI API usage to control costs
5. **Test First**: Always test before real lecture

### Cost Management

- Whisper: Free (local model)
- GPT-4 API: ~$0.03 per 1K tokens
- Typical lecture: $1-5 depending on questions
- Use GPT-3.5-turbo to reduce costs (10x cheaper)

### Performance Tips

1. **Transcription Latency**: 30 seconds by default
   - Reduce for faster updates (less accurate)
   - Increase for better accuracy (slower)

2. **Question Processing**: 3-5 seconds
   - Mostly OpenAI API call time
   - Cache common questions to speed up

---

## ❓ Troubleshooting

### "Whisper model not found"
**Fix**: First run downloads model (~75MB). Wait 1-2 minutes.

### "No transcription appearing"
**Fix**: 
- Check microphone permissions
- Speak into microphone
- Wait 30 seconds for first chunk

### "OpenAI API error"
**Fix**: 
- Check API key in `backend/.env`
- Verify at https://platform.openai.com/api-keys
- Check you have credits

### "Port already in use"
**Fix**:
```bash
# Backend (port 8000)
lsof -i :8000  # Mac/Linux
kill -9 <PID>

# Frontend (port 3000)
lsof -i :3000
kill -9 <PID>
```

### "npm install fails"
**Fix**:
```bash
cd frontend
rm -rf node_modules package-lock.json
npm cache clean --force
npm install
```

---

## 📞 Support

### Check Logs

**Backend**: Look at terminal running uvicorn
**Frontend**: Open browser DevTools → Console
**Database**: `sqlite3 backend/education_system.db`

### Documentation

- Full docs: `README.md`
- Development: `DEVELOPMENT.md`
- Testing: `TESTING.md`
- API docs: http://localhost:8000/docs

### Debug Mode

Backend logs:
```python
# In backend/app/main.py, add:
import logging
logging.basicConfig(level=logging.DEBUG)
```

---

## 🎓 Demo Script

### 3-Minute Demo

1. **Introduction (30s)**
   - "This is an AI-powered bidirectional education system"
   - "It makes lectures more interactive without disrupting flow"

2. **Show Transcription (60s)**
   - Start lecture
   - Speak: "Today we'll learn about machine learning. Machine learning is..."
   - Show real-time transcription appearing

3. **Show Q&A (60s)**
   - Send test question: "What is supervised learning?"
   - Show AI generates instant answer
   - Show question filtered as "important"
   - Professor adds additional answer

4. **Highlight Benefits (30s)**
   - Students get instant help
   - Professor sees only important questions
   - No lecture interruption
   - Context-aware AI answers

---

## 🚢 Next Steps

### For Hackathon

- [x] Core functionality working
- [x] Demo-ready UI
- [x] Test workflow
- [ ] Prepare presentation
- [ ] Record demo video
- [ ] Polish UI

### For Production

- [ ] Add user authentication
- [ ] Deploy to cloud (AWS/GCP/Azure)
- [ ] Set up PostgreSQL
- [ ] Implement analytics dashboard
- [ ] Add student web interface
- [ ] Mobile app
- [ ] LMS integration

---

## 🏆 Project Highlights

**What Makes This Special:**

1. **Bidirectional**: Serves both professors AND students
2. **Real-time**: Instant transcription and Q&A
3. **Intelligent**: AI filters questions by importance
4. **Context-Aware**: Uses lecture content for answers
5. **Non-Disruptive**: No interruption to lecture flow
6. **Scalable**: Can handle many students simultaneously

**Technology Stack:**

- 🐍 Python FastAPI (backend)
- ⚛️ React (frontend)
- 🎤 OpenAI Whisper (transcription)
- 🤖 GPT-4 (Q&A and filtering)
- 🌐 Student Web Portal (student interface)
- 🔌 WebSocket (real-time)
- 🗄️ SQLite/PostgreSQL (database)

---

**Made with ❤️ for Interactive Education**

