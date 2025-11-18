from openai import OpenAI
from app.config import settings
from app.database import SessionLocal
from app.models.question import Question
from app.models.answer import Answer, AnswerType
from app.services.whisper_service import whisper_service
from app.api.lectures import manager
import logging
import asyncio
import sys
import os

logger = logging.getLogger(__name__)

# Import LM Backend from backend directory
try:
    # Add backend directory to path
    backend_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
    if backend_path not in sys.path:
        sys.path.insert(0, backend_path)
    
    from lm_backend_complete import LMBackend
    lm_backend = LMBackend()
    LM_BACKEND_AVAILABLE = True
    logger.info("✅ LM Backend initialized successfully")
except Exception as e:
    LM_BACKEND_AVAILABLE = False
    logger.warning(f"⚠️ LM Backend not available: {str(e)}")
    lm_backend = None

# Initialize OpenAI client (fallback)
try:
    client = OpenAI(api_key=settings.openai_api_key)
except Exception:
    client = None


def filter_question(question_text: str, context: str, previous_questions: list) -> dict:
    """
    Filter and evaluate question quality (LLM service not configured - using simple logic)
    Returns: {
        "is_good_question": bool,
        "reason": str,
        "suggested_improvement": str (optional)
    }
    """
    # Since LLM is not configured, mark all questions as good for professor review
    logger.info(f"Filtering question (no LLM): {question_text[:50]}...")
    return {
        "is_good_question": True,
        "reason": "Question flagged for review (LLM service not configured)",
        "relevance_score": 8
    }


async def generate_answer_with_lm(question_text: str, context: str, lecture_materials: str = "") -> dict:
    """
    Generate an answer using the LM Backend
    
    Returns:
        dict with:
            - should_be_answered: 0 (AI answers) or 1 (professor should answer)
            - LLM_response: the generated answer text
    """
    logger.info(f"Generating answer with LM Backend for: {question_text[:50]}...")
    
    if not LM_BACKEND_AVAILABLE or not lm_backend:
        # Fallback to simple response
        logger.warning("LM Backend not available, using fallback")
        answer_parts = []
        answer_parts.append("📝 QUESTION:")
        answer_parts.append(question_text)
        answer_parts.append("")
        answer_parts.append("📖 RECENT LECTURE TRANSCRIPT:")
        
        if context and context.strip():
            answer_parts.append(context.strip())
        else:
            answer_parts.append("(No transcript available yet)")
        
        if lecture_materials:
            answer_parts.append("")
            answer_parts.append("📚 LECTURE MATERIALS:")
            answer_parts.append(lecture_materials)
        
        return {
            "should_be_answered": 1,  # Flag for professor review when LLM not available
            "LLM_response": "\n".join(answer_parts)
        }
    
    # Prepare context list for LM backend
    context_list = []
    
    if context and context.strip():
        context_list.append(f"Recent lecture transcript: {context.strip()}")
    
    if lecture_materials and lecture_materials.strip():
        context_list.append(f"Lecture materials: {lecture_materials.strip()}")
    
    # Call LM backend
    try:
        result = await lm_backend.generate_answer_with_context(
            question=question_text,
            context=context_list if context_list else None
        )
        
        logger.info(f"✅ LM Backend response generated (should_be_answered={result['should_be_answered']})")
        return result
        
    except Exception as e:
        logger.error(f"Error calling LM backend: {str(e)}")
        # Return fallback response
        return {
            "should_be_answered": 1,
            "LLM_response": f"Error generating response: {str(e)}"
        }


def generate_answer(question_text: str, context: str, lecture_materials: str = "") -> str:
    """
    Generate an answer (Legacy synchronous version - for backward compatibility)
    """
    logger.info(f"Generating answer (legacy) for: {question_text[:50]}...")
    
    # Return the transcript context and the question
    answer_parts = []
    
    answer_parts.append("📝 QUESTION:")
    answer_parts.append(question_text)
    answer_parts.append("")
    answer_parts.append("📖 RECENT LECTURE TRANSCRIPT:")
    
    if context and context.strip():
        answer_parts.append(context.strip())
    else:
        answer_parts.append("(No transcript available yet)")
    
    if lecture_materials:
        answer_parts.append("")
        answer_parts.append("📚 LECTURE MATERIALS:")
        answer_parts.append(lecture_materials)
    
    return "\n".join(answer_parts)


async def summarize_lecture_context(context: str) -> str:
    """
    Summarize the lecture context to show when the question was asked
    """
    if not context or not context.strip():
        return "No lecture context available"
    
    try:
        if not client:
            return "Context unavailable"
        
        # Very short summary of what was being discussed
        response = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[{
                "role": "user",
                "content": f"""Summarize what topic was being discussed in this lecture transcript in ONE short sentence (max 10 words):

{context[:500]}

Format: "Discussing [topic]" or "Explaining [concept]"
Be specific and concise."""
            }],
            temperature=0.3,
            max_tokens=30
        )
        
        summary = response.choices[0].message.content.strip()
        return summary
    except Exception as e:
        logger.warning(f"Failed to summarize context: {e}")
        return "During lecture"


async def process_question(question_id: int, db_session=None) -> dict:
    """
    Process a student question: filter, generate answer, notify professor if needed
    Uses the new LM backend with should_be_answered flag
    """
    db = db_session or SessionLocal()
    try:
        # Get question
        question = db.query(Question).filter(Question.id == question_id).first()
        if not question:
            return {"error": "Question not found"}
        
        # Get lecture context
        context = whisper_service.get_recent_context(question.lecture_id, minutes=10)
        
        # Summarize the context for display
        context_summary = await summarize_lecture_context(context)
        question.context = context_summary  # Store summary instead of full context
        
        # Get lecture materials
        from app.models.lecture import Lecture
        lecture = db.query(Lecture).filter(Lecture.id == question.lecture_id).first()
        lecture_materials = lecture.materials if lecture and lecture.materials else ""
        
        # Generate AI answer using LM backend (use full context for answer generation)
        # This returns: {"should_be_answered": 0 or 1, "LLM_response": "..."}
        lm_result = await generate_answer_with_lm(question.question_text, context, lecture_materials)
        
        # Extract fields
        should_be_answered_by_professor = lm_result.get("should_be_answered", 1) == 1
        answer_text = lm_result.get("LLM_response", "")
        
        # Update question status based on LM backend response
        question.is_filtered = should_be_answered_by_professor
        
        if should_be_answered_by_professor:
            question.filter_reason = "Question requires professor's attention (flagged by LM)"
        else:
            question.filter_reason = "AI-answered question"
        
        # Save AI answer
        answer = Answer(
            question_id=question_id,
            answer_text=answer_text,
            answer_type=AnswerType.LLM
        )
        db.add(answer)
        
        # Commit to database FIRST before broadcasting
        if question.is_filtered:
            question.notified_professor = True
        
        db.commit()
        logger.info(f"✅ Question {question_id} saved to database (should_be_answered={should_be_answered_by_professor})")
        
        # NOW broadcast via WebSocket after DB commit
        if question.is_filtered:
            await manager.broadcast({
                "type": "important_question",
                "question_id": question.id,
                "student_name": question.student_name,
                "question_text": question.question_text,
                "reason": question.filter_reason,
                "lecture_time": question.lecture_time,
                "should_be_answered": 1
            }, question.lecture_id)
            logger.info(f"📢 Broadcast important_question for {question_id}")
        else:
            # Also broadcast regular questions so frontend updates
            await manager.broadcast({
                "type": "new_question",
                "question_id": question.id,
                "lecture_id": question.lecture_id,
                "should_be_answered": 0
            }, question.lecture_id)
            logger.info(f"📢 Broadcast new_question for {question_id}")
        
        return {
            "status": "success",
            "question_id": question_id,
            "filtered": question.is_filtered,
            "should_be_answered": 1 if should_be_answered_by_professor else 0,
            "answer": answer_text
        }
        
    except Exception as e:
        logger.error(f"Error processing question: {str(e)}")
        return {"error": str(e)}
    finally:
        if not db_session:
            db.close()


async def process_question_async(question_id: int, db_session):
    """Async wrapper for processing questions (legacy - kept for compatibility)"""
    result = await process_question(question_id, db_session)
    return result

