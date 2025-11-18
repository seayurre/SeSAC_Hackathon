# Test Guide

## Complete System Test

### Prerequisites
1. Backend running on http://localhost:8000
2. OpenAI API key configured in `.env`

### Automated Test

Run the complete workflow test:

```bash
cd backend
source venv/bin/activate  # On Windows: venv\Scripts\activate
python test_workflow.py
```

This will:
1. Check API health
2. Start a lecture
3. Send 5 test questions
4. Process questions with AI
5. Display filtered questions
6. Professor answers one question
7. Stop the lecture

### Manual Testing Steps

#### Step 1: Start Backend

```bash
cd backend
source venv/bin/activate
uvicorn app.main:app --reload
```

Verify at: http://localhost:8000/docs

#### Step 2: Start Frontend

```bash
cd frontend
npm run dev
```

Open: http://localhost:3000

#### Step 3: Test Lecture Flow

1. **Start Lecture**
   - Enter title: "Introduction to Machine Learning"
   - Enter description: "Basic ML concepts"
   - Click "Start Lecture"
   - ✅ Lecture control panel should show active lecture

2. **Test Transcription**
   - Speak into microphone: "Hello, today we will learn about machine learning"
   - ✅ Transcription should appear in left panel within 30 seconds
   - Note: First run may take time to download Whisper model

3. **Send Test Question**
   - Click "Send Test Question"
   - Enter: "What is machine learning?"
   - Click Send
   - ✅ Question should appear in right panel
   - ✅ AI answer should appear below question
   - ✅ If filtered as important, should have red background

4. **More Test Questions**
   
   Good questions (should be filtered):
   - "Can you explain supervised learning?"
   - "What's the difference between classification and regression?"
   - "How does the gradient descent algorithm work?"
   
   Bad questions (should NOT be filtered):
   - "abc"
   - "What time is it?"
   - "Same question as before: What is machine learning?"

5. **Professor Answer**
   - Click on an important question (red)
   - Type answer in bottom input
   - Click Send
   - ✅ Professor answer should appear under question

6. **Stop Lecture**
   - Click "End Lecture"
   - ✅ Recording should stop
   - ✅ Success message should appear

#### Step 4: Test API Directly

Using curl or Postman:

```bash
# 1. Start lecture
curl -X POST http://localhost:8000/api/lectures/start \
  -H "Content-Type: application/json" \
  -d '{"professor_id":"prof_001","title":"Test Lecture","description":"Test"}'

# Note the lecture ID from response

# 2. Send question
curl -X POST "http://localhost:8000/api/webhooks/test-question?question_text=What%20is%20AI&student_name=TestStudent"

# 3. Get questions
curl http://localhost:8000/api/questions/lecture/1

# 4. Stop lecture
curl -X POST http://localhost:8000/api/lectures/1/stop
```

#### Step 5: Test WebSocket

Open browser console on dashboard:

```javascript
const ws = new WebSocket('ws://localhost:8000/api/lectures/1/ws');
ws.onopen = () => console.log('✅ Connected');
ws.onmessage = (e) => console.log('📨 Message:', JSON.parse(e.data));
ws.onerror = (e) => console.error('❌ Error:', e);
```

Expected messages:
- `{"type": "transcription", ...}` - New transcription
- `{"type": "important_question", ...}` - Important question
- `{"type": "lecture_ended", ...}` - Lecture ended

## Testing Checklist

### Backend Tests

- [ ] API starts without errors
- [ ] Database initializes correctly
- [ ] Health endpoint returns 200
- [ ] Lecture CRUD operations work
- [ ] Question creation works
- [ ] OpenAI service filters questions
- [ ] OpenAI service generates answers
- [ ] WebSocket connections work
- [ ] Transcription service initializes

### Frontend Tests

- [ ] App loads without errors
- [ ] Lecture control panel works
- [ ] Can start a lecture
- [ ] Can stop a lecture
- [ ] Transcription view displays
- [ ] Question feed displays
- [ ] WebSocket connects successfully
- [ ] Real-time updates work
- [ ] Can send test questions
- [ ] Can answer questions as professor

### Integration Tests

- [ ] Complete workflow runs end-to-end
- [ ] Questions are filtered correctly
- [ ] AI generates relevant answers
- [ ] Context from transcription is used
- [ ] Professor notifications work
- [ ] Real-time updates are instant

### Performance Tests

- [ ] Transcription has < 3 second latency
- [ ] Question processing < 5 seconds
- [ ] UI remains responsive during transcription
- [ ] WebSocket reconnects on failure
- [ ] Memory usage is stable

## Common Test Failures

### "Whisper model not found"
**Solution**: First run downloads model. Wait 1-2 minutes.

### "OpenAI API error"
**Solution**: Check `.env` has valid `OPENAI_API_KEY`

### "No audio transcription"
**Solution**: 
- Check microphone permissions
- Test: `python -c "import sounddevice; print(sounddevice.query_devices())"`
- Ensure default input device is set

### "WebSocket connection failed"
**Solution**:
- Backend must be running
- Check proxy in `vite.config.js`
- Try direct WS URL

### "Questions not appearing"
**Solution**:
- Check browser console for errors
- Verify WebSocket connected
- Click refresh button
- Check backend logs

## Testing Tips

1. **Keep Console Open**: Browser dev tools show real-time errors
2. **Check Backend Logs**: Terminal shows processing details
3. **Use API Docs**: http://localhost:8000/docs for manual API testing
4. **Test Incrementally**: Test each component before integration
5. **Clear Database**: Delete `education_system.db` for fresh start

## Mock Data

For testing without microphone:

```python
# In backend/app/api/lectures.py, add test endpoint:
@router.post("/{lecture_id}/test-transcription")
async def test_transcription(lecture_id: int, text: str, db: Session = Depends(get_db)):
    transcription = Transcription(
        lecture_id=lecture_id,
        text=text,
        start_time=0.0,
        end_time=5.0
    )
    db.add(transcription)
    db.commit()
    return {"status": "ok"}
```

Then:
```bash
curl -X POST "http://localhost:8000/api/lectures/1/test-transcription?text=This%20is%20test%20transcription"
```

## Production Testing

Before deploying:

1. **Load Testing**: Use `locust` or `k6` to test concurrent users
2. **Security**: Run `bandit` on backend code
3. **Dependencies**: Check for vulnerabilities with `pip-audit`
4. **Browser Testing**: Test on Chrome, Firefox, Safari
5. **Mobile**: Test responsive design
6. **Network**: Test on slow connections

## Troubleshooting

### Backend Won't Start
```bash
# Check port 8000 is free
lsof -i :8000  # Mac/Linux
netstat -ano | findstr :8000  # Windows

# Check Python environment
which python
pip list
```

### Frontend Won't Start
```bash
# Clear node modules
rm -rf node_modules package-lock.json
npm install

# Clear cache
npm cache clean --force
```

### Database Issues
```bash
# Reset database
cd backend
rm education_system.db
# Restart backend
```

