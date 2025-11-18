from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Boolean, Text, Float
from sqlalchemy.orm import relationship
from datetime import datetime
from app.database import Base


class Question(Base):
    __tablename__ = "questions"
    
    id = Column(Integer, primary_key=True, index=True)
    lecture_id = Column(Integer, ForeignKey("lectures.id"), nullable=False)
    student_id = Column(String, nullable=False)  # Student identifier
    student_name = Column(String, nullable=True)
    question_text = Column(Text, nullable=False)
    timestamp = Column(DateTime, default=datetime.utcnow)
    lecture_time = Column(Float, nullable=True)  # Seconds from lecture start
    context = Column(Text, nullable=True)  # Lecture context at time of question
    is_filtered = Column(Boolean, default=False)  # True if passed quality filter
    filter_reason = Column(String, nullable=True)  # Why it was filtered/approved
    notified_professor = Column(Boolean, default=False)
    
    # Relationships
    lecture = relationship("Lecture", back_populates="questions")
    answers = relationship("Answer", back_populates="question", cascade="all, delete-orphan")

