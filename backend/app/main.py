from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.database import init_db
from app.api import lectures, webhooks, questions, quizzes, matched_responses

app = FastAPI(
    title="Interactive Education System",
    description="Bidirectional education system with real-time transcription and AI-powered Q&A",
    version="1.0.0"
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize database
@app.on_event("startup")
async def startup_event():
    init_db()
    
    # Initialize WhisperService with API key
    from app.services.whisper_service import whisper_service
    whisper_service.api_key = settings.openai_api_key
    
    print("🚀 Application started")
    print(f"✅ OpenAI API configured: {bool(settings.openai_api_key and settings.openai_api_key != 'your-api-key-here')}")

# Include routers
app.include_router(lectures.router, prefix="/api/lectures", tags=["lectures"])
app.include_router(webhooks.router, prefix="/api/webhooks", tags=["webhooks"])
app.include_router(questions.router, prefix="/api/questions", tags=["questions"])
app.include_router(quizzes.router, prefix="/api/quizzes", tags=["quizzes"])
app.include_router(matched_responses.router, prefix="/api/matched-responses", tags=["matched-responses"])

@app.get("/")
async def root():
    return {
        "message": "Interactive Education System API",
        "version": "1.0.0",
        "status": "running"
    }

@app.get("/health")
async def health_check():
    return {"status": "healthy"}

