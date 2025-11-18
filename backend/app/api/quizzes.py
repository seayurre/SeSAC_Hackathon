from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Optional
from pydantic import BaseModel, Field
from app.database import get_db
from app.models.quiz import Quiz
from app.models.lecture import Lecture
from app.models.transcription import Transcription
import logging
import os

# Import LMBackend for AI quiz generation
try:
    from backend.lm_backend_complete import LMBackend
    LM_BACKEND_AVAILABLE = True
except ImportError:
    try:
        from lm_backend_complete import LMBackend
        LM_BACKEND_AVAILABLE = True
    except ImportError:
        LM_BACKEND_AVAILABLE = False
        LMBackend = None

logger = logging.getLogger(__name__)

# Initialize LMBackend instance (lazy loading)
_lm_backend = None

def get_lm_backend():
    global _lm_backend
    if _lm_backend is None and LM_BACKEND_AVAILABLE:
        try:
            _lm_backend = LMBackend(
                database_url=os.getenv("DATABASE_URL"),
                openai_api_key=os.getenv("OPENAI_API_KEY")
            )
            logger.info("✅ LMBackend initialized for quiz generation")
        except Exception as e:
            logger.error(f"❌ Failed to initialize LMBackend: {e}")
            return None
    return _lm_backend

router = APIRouter()


# Pydantic models
class QuizCreate(BaseModel):
    lecture_id: int
    question: str
    choice_a: str
    choice_b: str
    choice_c: str
    choice_d: str
    correct_answer: str = Field(..., pattern="^[A-D]$", description="Must be A, B, C, or D")


class QuizResponse(BaseModel):
    id: int
    lecture_id: int
    question: str
    choice_a: str
    choice_b: str
    choice_c: str
    choice_d: str
    correct_answer: str
    
    class Config:
        from_attributes = True


class QuizResponseWithoutAnswer(BaseModel):
    """Quiz response without the correct answer (for students)"""
    id: int
    lecture_id: int
    question: str
    choice_a: str
    choice_b: str
    choice_c: str
    choice_d: str
    
    class Config:
        from_attributes = True


@router.get("/lecture/{lecture_id}", response_model=List[QuizResponseWithoutAnswer])
async def get_quizzes_by_lecture(
    lecture_id: int, 
    include_answer: bool = False,
    db: Session = Depends(get_db)
):
    """
    Get all quizzes for a specific lecture.
    By default, does not include correct answers (for students).
    Set include_answer=true to include answers (for professors).
    """
    # Check if lecture exists
    lecture = db.query(Lecture).filter(Lecture.id == lecture_id).first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")
    
    # Get all quizzes for this lecture
    quizzes = db.query(Quiz).filter(Quiz.lecture_id == lecture_id).all()
    
    if include_answer:
        # Return with answers (for professors)
        return [QuizResponse.model_validate(quiz) for quiz in quizzes]
    else:
        # Return without answers (for students)
        return quizzes


@router.get("/{quiz_id}", response_model=QuizResponse)
async def get_quiz(quiz_id: int, db: Session = Depends(get_db)):
    """Get a specific quiz by ID (includes correct answer)"""
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")
    return quiz


@router.post("/generate", response_model=QuizResponse)
async def generate_quiz(
    lecture_id: int,
    difficulty: str = "medium",
    db: Session = Depends(get_db)
):
    """
    Generate a single quiz question for a lecture using AI based on lecture transcriptions.
    
    Args:
        lecture_id: ID of the lecture to generate quiz for
        difficulty: Quiz difficulty - "easy", "medium", or "hard" (default: "medium")
    
    Returns:
        A single generated quiz (multiple choice format)
    """
    # Check if lecture exists
    lecture = db.query(Lecture).filter(Lecture.id == lecture_id).first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")
    
    # Check if LMBackend is available
    lm_backend = get_lm_backend()
    if not lm_backend:
        raise HTTPException(
            status_code=503,
            detail="AI quiz generation service is not available. Please check OpenAI API key configuration."
        )
    
    logger.info(f"🤖 Generating 1 AI quiz for lecture {lecture_id} (difficulty: {difficulty})")
    
    try:
        # Get lecture transcriptions to use as context
        transcriptions = db.query(Transcription).filter(
            Transcription.lecture_id == lecture_id
        ).order_by(Transcription.start_time).all()
        
        if not transcriptions:
            raise HTTPException(
                status_code=400,
                detail="No transcriptions found for this lecture. Cannot generate quiz without lecture content."
            )
        
        # Combine transcriptions to create context
        transcription_text = " ".join([t.text for t in transcriptions[:50]])  # Use first 50 transcriptions
        topic = lecture.title or f"Lecture {lecture_id}"
        
        # Generate quiz using LMBackend (only 1 question)
        quiz_result = await lm_backend.generate_quiz(
            topic=topic + "\n\nLecture Content:\n" + transcription_text[:2000],  # Limit context size
            num_questions=1,  # Only generate 1 question
            difficulty=difficulty,
            quiz_types=["multiple_choice"],  # Only generate multiple choice for current model
            course_id=str(lecture_id),
            use_context=False,  # We're providing context directly in topic
            save_to_db=False,  # We'll save to our own DB
            created_by="system"
        )
        
        if "error" in quiz_result:
            raise HTTPException(
                status_code=500,
                detail=f"Failed to generate quiz: {quiz_result['error']}"
            )
        
        generated_questions = quiz_result.get("questions", [])
        if not generated_questions:
            raise HTTPException(
                status_code=500,
                detail="AI did not generate any questions"
            )
        
        # Get the first (and only) question
        q_data = generated_questions[0]
        
        if q_data.get("type") != "multiple_choice" or "options" not in q_data:
            raise HTTPException(
                status_code=500,
                detail="Generated question is not in multiple choice format"
            )
        
        options = q_data["options"]
        
        # Ensure we have exactly 4 options
        while len(options) < 4:
            options.append(f"Option {len(options) + 1}")
        
        # Find correct answer letter
        correct_answer_text = q_data.get("correct_answer", "")
        correct_letter = "A"
        for idx, opt in enumerate(options[:4]):
            if opt == correct_answer_text:
                correct_letter = chr(65 + idx)  # A, B, C, D
                break
        
        # Create quiz in our database
        new_quiz = Quiz(
            lecture_id=lecture_id,
            question=q_data["question"],
            choice_a=options[0] if len(options) > 0 else "Option A",
            choice_b=options[1] if len(options) > 1 else "Option B",
            choice_c=options[2] if len(options) > 2 else "Option C",
            choice_d=options[3] if len(options) > 3 else "Option D",
            correct_answer=correct_letter
        )
        
        db.add(new_quiz)
        db.commit()
        db.refresh(new_quiz)
        
        logger.info(f"✅ Successfully generated 1 AI quiz (ID: {new_quiz.id}) for lecture {lecture_id}")
        
        return new_quiz
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Error generating quiz: {str(e)}")
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"Failed to generate quiz: {str(e)}"
        )


@router.post("/", response_model=QuizResponse)
async def create_quiz(quiz: QuizCreate, db: Session = Depends(get_db)):
    """Create a new quiz manually"""
    # Check if lecture exists
    lecture = db.query(Lecture).filter(Lecture.id == quiz.lecture_id).first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")
    
    # Create the quiz
    new_quiz = Quiz(
        lecture_id=quiz.lecture_id,
        question=quiz.question,
        choice_a=quiz.choice_a,
        choice_b=quiz.choice_b,
        choice_c=quiz.choice_c,
        choice_d=quiz.choice_d,
        correct_answer=quiz.correct_answer.upper()
    )
    
    db.add(new_quiz)
    db.commit()
    db.refresh(new_quiz)
    
    logger.info(f"✅ Quiz created with ID {new_quiz.id} for lecture {quiz.lecture_id}")
    
    return new_quiz


@router.delete("/{quiz_id}")
async def delete_quiz(quiz_id: int, db: Session = Depends(get_db)):
    """Delete a quiz"""
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")
    
    db.delete(quiz)
    db.commit()
    
    return {"message": "Quiz deleted successfully", "quiz_id": quiz_id}

