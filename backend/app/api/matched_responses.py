from fastapi import APIRouter
from fastapi.responses import PlainTextResponse
import logging
import os
import random

logger = logging.getLogger(__name__)

router = APIRouter()

# Load dummy lecture content
DUMMY_LECTURE_CONTENT = []
try:
    dummy_path = os.path.join(os.path.dirname(__file__), "..", "..", "..", "dummy_lec.txt")
    with open(dummy_path, "r", encoding="utf-8") as f:
        DUMMY_LECTURE_CONTENT = [line.strip() for line in f.readlines() if line.strip()]
    logger.info(f"✅ Loaded {len(DUMMY_LECTURE_CONTENT)} lines from dummy_lec.txt")
except Exception as e:
    logger.warning(f"⚠️ Could not load dummy_lec.txt: {e}")
    DUMMY_LECTURE_CONTENT = [
        "뭔가 공직이 못 푸는 문제를 풀 수 있지 않을까 하는 기대감이 있었어요.",
        "지금은 다 잘 되죠. 솔직히 완전히 일반화나 뭐 굉장히 이제 굉장히 고위 수준의 기능으로 가면 아직은 빈 구멍이 많지만",
        "스케일 UP 하면 데이터 많이 주고 학습 많이 시키고 스케일 UP 하면 잘 되는데"
    ]


@router.get("/summary/{lecture_id}", response_class=PlainTextResponse)
async def get_matching_summary(lecture_id: int) -> str:
    """
    Get a fake summary of matched student questions and teacher answers.
    
    Returns plain text formatted for easy sharing in group chat:
    
    1. Student's Question: [question]
       Teacher's answer: [answer]
    
    2. Student's Question: [question]
       Teacher's answer: [answer]
    """
    logger.info(f"📊 Generating fake matching summary for lecture {lecture_id}")
    
    # Generate 5-8 random matches
    num_matches = random.randint(5, 8)
    
    # Select random lines from dummy_lec.txt
    if len(DUMMY_LECTURE_CONTENT) >= num_matches * 2:
        selected_lines = random.sample(DUMMY_LECTURE_CONTENT, num_matches * 2)
    else:
        # If not enough lines, repeat some
        selected_lines = random.choices(DUMMY_LECTURE_CONTENT, k=num_matches * 2)
    
    # Build text output
    output_lines = [f"📊 Lecture {lecture_id} - Question & Answer Matching Summary\n"]
    output_lines.append(f"Total Matches: {num_matches}\n")
    output_lines.append("=" * 70)
    output_lines.append("")
    
    for i in range(num_matches):
        question_line = selected_lines[i * 2]
        answer_line = selected_lines[i * 2 + 1]
        
        # Format as question (add ? if not present)
        question = question_line if question_line.endswith('?') else question_line + "?"
        
        # Format as answer (use next line)
        answer = answer_line
        
        # Add to output
        output_lines.append(f"{i + 1}. Student's Question:")
        output_lines.append(f"   {question}")
        output_lines.append("")
        output_lines.append(f"   Teacher's answer:")
        output_lines.append(f"   {answer}")
        output_lines.append("")
        output_lines.append("-" * 70)
        output_lines.append("")
    
    return "\n".join(output_lines)
