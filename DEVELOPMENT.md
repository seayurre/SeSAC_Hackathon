# Development Guide

## Local Development

### Backend Development

```bash
cd backend
source venv/bin/activate  # On Windows: venv\Scripts\activate
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

API Documentation: http://localhost:8000/docs

### Frontend Development

```bash
cd frontend
npm run dev
```

App: http://localhost:3000

## Testing the System

### 1. Test Basic API

```bash
# Health check
curl http://localhost:8000/health

# Start a lecture
curl -X POST http://localhost:8000/api/lectures/start \
  -H "Content-Type: application/json" \
  -d '{
    "professor_id": "prof_001",
    "title": "Test Lecture",
    "description": "Testing the system"
  }'
```

### 2. Test Transcription

The Whisper service will automatically:
- Capture audio from your default microphone
- Transcribe in 30-second chunks
- Send updates via WebSocket
- Store in database

To test:
1. Start a lecture in the dashboard
2. Speak into your microphone
3. Watch transcription appear in real-time

### 3. Test Question Flow

#### Option A: Using Test Interface
1. Start a lecture
2. Click "Send Test Question" in the dashboard
3. Enter: "What is the difference between supervised and unsupervised learning?"
4. Observe:
   - Question appears in feed
   - AI generates answer
   - If filtered as important, highlighted in red

#### Option B: Using API
```bash
curl -X POST "http://localhost:8000/api/webhooks/test-question?question_text=What%20is%20machine%20learning&student_name=Test%20Student"
```

### 4. Test WebSocket Connection

```javascript
const ws = new WebSocket('ws://localhost:8000/api/lectures/1/ws');

ws.onopen = () => console.log('Connected');
ws.onmessage = (event) => console.log('Received:', JSON.parse(event.data));
```

## Common Issues

### Whisper Model Download
First run downloads the model (~75MB for base):
```
Downloading whisper model...
```
This is normal and only happens once.

### Microphone Access
If transcription doesn't work:
1. Check microphone permissions
2. Test microphone: `python -c "import sounddevice; print(sounddevice.query_devices())"`
3. Verify default input device

### OpenAI API Errors
```
Error: Incorrect API key provided
```
Solution: Check `.env` file has correct `OPENAI_API_KEY`

### WebSocket Connection Failed
```
WebSocket connection failed
```
Solution:
1. Ensure backend is running
2. Check proxy configuration in `vite.config.js`
3. Try direct connection to `ws://localhost:8000`

## Database Management

### View Database
```bash
cd backend
sqlite3 education_system.db

# List tables
.tables

# View lectures
SELECT * FROM lectures;

# View questions
SELECT * FROM questions;
```

### Reset Database
```bash
cd backend
rm education_system.db
# Restart server to recreate
```

## Code Structure

### Adding a New API Endpoint

1. Create route in `backend/app/api/`:
```python
@router.get("/my-endpoint")
async def my_function(db: Session = Depends(get_db)):
    return {"message": "Hello"}
```

2. Register in `backend/app/main.py`:
```python
app.include_router(my_router, prefix="/api/my", tags=["my"])
```

### Adding a New React Component

1. Create in `frontend/src/components/`:
```jsx
export default function MyComponent() {
  return <div>My Component</div>
}
```

2. Import in `App.jsx`:
```jsx
import MyComponent from './components/MyComponent'
```

## Performance Optimization

### Backend
- Use connection pooling for database
- Implement caching for frequent queries
- Optimize Whisper model size (tiny/base for speed)

### Frontend
- Use React.memo for expensive components
- Implement virtual scrolling for long lists
- Debounce API calls

## Deployment Checklist

- [ ] Set `DEBUG=False` in production
- [ ] Use PostgreSQL instead of SQLite
- [ ] Set up HTTPS for WebSocket (wss://)
- [ ] Configure CORS properly
- [ ] Set up proper authentication
- [ ] Monitor OpenAI API usage
- [ ] Set up error tracking (Sentry)
- [ ] Configure backup for database
- [ ] Set up CI/CD pipeline
- [ ] Load testing

## API Rate Limits

### OpenAI API
- GPT-4: Rate limits vary by plan
- Monitor usage at https://platform.openai.com/usage
- Implement exponential backoff for errors


## Debugging

### Enable Debug Logging

Backend (`backend/app/main.py`):
```python
import logging
logging.basicConfig(level=logging.DEBUG)
```

### Monitor WebSocket Messages

Browser console:
```javascript
// Add to TranscriptionView.jsx or QuestionFeed.jsx
websocket.onmessage = (event) => {
  console.log('WS Message:', event.data);
}
```

### Check Database Queries

Add to any database operation:
```python
from sqlalchemy import event
from sqlalchemy.engine import Engine

@event.listens_for(Engine, "before_cursor_execute")
def receive_before_cursor_execute(conn, cursor, statement, params, context, executemany):
    print("SQL:", statement)
```

