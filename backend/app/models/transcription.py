from sqlalchemy import Column, Integer, String, DateTime, Float, ForeignKey, Text
from sqlalchemy.orm import relationship
from datetime import datetime
from app.database import Base


class Transcription(Base):
    __tablename__ = "transcriptions"
    
    id = Column(Integer, primary_key=True, index=True)
    lecture_id = Column(Integer, ForeignKey("lectures.id"), nullable=False)
    text = Column(Text, nullable=False)
    timestamp = Column(DateTime, default=datetime.utcnow)
    start_time = Column(Float, nullable=False)  # Seconds from lecture start
    end_time = Column(Float, nullable=False)    # Seconds from lecture start
    
    # Relationship
    lecture = relationship("Lecture", back_populates="transcriptions")

