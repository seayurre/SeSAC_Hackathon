from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Boolean, Text, Enum
from sqlalchemy.orm import relationship
from datetime import datetime
import enum
from app.database import Base


class AnswerType(enum.Enum):
    LLM = "llm"
    PROFESSOR = "professor"


class Answer(Base):
    __tablename__ = "answers"
    
    id = Column(Integer, primary_key=True, index=True)
    question_id = Column(Integer, ForeignKey("questions.id"), nullable=False)
    answer_text = Column(Text, nullable=False)
    answer_type = Column(Enum(AnswerType), nullable=False)
    timestamp = Column(DateTime, default=datetime.utcnow)
    sent_to_student = Column(Boolean, default=False)
    
    # Relationship
    question = relationship("Question", back_populates="answers")

