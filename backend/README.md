# Interactive Education System - Backend

FastAPI backend for the Interactive Education System with real-time lecture transcription and AI-powered Q&A.

## Setup

1. Create a virtual environment:
```bash
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
```

2. Install dependencies:
```bash
pip install -r requirements.txt
```

3. Set up environment variables:
```bash
cp .env.example .env
# Edit .env with your API keys
```

4. Run the server:
```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

## API Endpoints

### Lectures
- `POST /api/lectures/start` - Start a new lecture
- `POST /api/lectures/{id}/stop` - Stop a lecture
- `GET /api/lectures/{id}` - Get lecture details
- `GET /api/lectures/{id}/transcriptions` - Get lecture transcriptions
- `WS /api/lectures/{id}/ws` - WebSocket for real-time updates

### Questions
- `GET /api/questions/lecture/{lecture_id}` - Get all questions for a lecture
- `POST /api/questions/{id}/answer` - Professor answers a question
- `GET /api/questions/lecture/{lecture_id}/filtered` - Get important questions

### Webhooks
- `POST /api/webhooks/student-question` - Submit student question
- `POST /api/webhooks/test-question` - Test endpoint for questions

## Whisper Integration

The system uses local Whisper model for transcription. To start recording:

```python
from app.services.whisper_service import whisper_service

# Start recording for a lecture
whisper_service.start_recording(lecture_id=1)

# Stop recording
whisper_service.stop_recording()
```

## Database

Using SQLite by default for easy setup. To use PostgreSQL:

1. Install PostgreSQL
2. Update `DATABASE_URL` in `.env`:
```
DATABASE_URL=postgresql://user:password@localhost:5432/education_system
```

## Development

Run with auto-reload:
```bash
uvicorn app.main:app --reload
```

View API docs: http://localhost:8000/docs

