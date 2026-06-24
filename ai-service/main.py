import uvicorn
import os
import io
import json
import tempfile
import re

from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
from typing import Optional
from groq import Groq

import whisper
from pydub import AudioSegment

load_dotenv()

AI_SERVICE_PORT = int(os.getenv("AI_SERVICE_PORT", 8000))
GROQ_API_KEY = os.getenv("GROQ_API_KEY")
GROQ_MODEL = os.getenv("GROQ_MODEL", "llama-3.1-8b-instant")

client = Groq(api_key=GROQ_API_KEY)

app = FastAPI(title="AI Interviewer Microservice", version="3.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

WHISPER_MODEL = None

try:
    print("Loading Whisper Model...")
    WHISPER_MODEL = whisper.load_model("base.en")
    print("Whisper Model Loaded Successfully")
except Exception as e:
    print("Whisper Loading Error:", e)


class QuestionRequest(BaseModel):
    role: str
    level: str
    count: int
    interview_type: str


class QuestionResponse(BaseModel):
    questions: list[str]
    model_used: str


class EvaluationRequest(BaseModel):
    question: str
    question_type: str
    role: str
    level: str
    user_answer: Optional[str] = ""
    user_code: Optional[str] = ""


class EvaluationResponse(BaseModel):
    technicalScore: int
    confidenceScore: int
    aiFeedback: str
    idealAnswer: str


@app.get("/")
async def root():
    return {
        "message": "AI Interviewer Service Running with Groq",
        "model": GROQ_MODEL,
    }


@app.post("/generate-questions", response_model=QuestionResponse)
async def generate_questions(request: QuestionRequest):
    try:
        if not GROQ_API_KEY:
            raise HTTPException(status_code=500, detail="GROQ_API_KEY missing in .env")

        is_coding_mix = request.interview_type.lower() == "coding-mix"

        system_prompt = """
You are a professional technical interviewer.

Return ONLY valid JSON.
No markdown.
No headings.
No explanation.
No answers.

JSON format:
{
  "questions": [
    "question one?",
    "question two?"
  ]
}
"""

        user_prompt = f"""
Generate exactly {request.count} unique interview questions.

Role: {request.role}
Level: {request.level}
Interview Type: {request.interview_type}

Rules:
- Questions must match role and level.
- Do not ask HR questions.
- Do not ask introduction questions.
- Every item must be a complete interview question.
"""

        if is_coding_mix:
            user_prompt += """
- Generate a mix of coding and oral technical questions.
- At least half questions must be practical coding, debugging, API, database, algorithm, or implementation based.
- Coding questions should be simple and suitable for the selected level.
"""
        else:
            user_prompt += """
- Generate oral technical questions only.
"""

        response = client.chat.completions.create(
            model=GROQ_MODEL,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.5,
            response_format={"type": "json_object"},
        )

        raw_text = response.choices[0].message.content
        print("RAW GROQ QUESTIONS:", raw_text)

        data = json.loads(raw_text)
        questions = data.get("questions", [])

        cleaned_questions = []

        for q in questions:
            q = str(q).strip()
            q = re.sub(r"^\d+[\).\s-]*", "", q)
            q = q.replace("*", "").replace("#", "").strip()

            if len(q) < 10:
                continue

            if not q.endswith("?"):
                q = q + "?"

            if q not in cleaned_questions:
                cleaned_questions.append(q)

        fallback_questions = [
            f"Write a practical solution for a common {request.role} problem?",
            f"Debug a real-world issue commonly faced by a {request.level} {request.role}?",
            f"Design a small project module related to {request.role} and explain its workflow?",
            f"Write or describe an implementation approach for an important {request.role} task?",
            f"How would you optimize performance in a {request.role} project?",
            f"What API, database, or tool-related problem would you solve as a {request.role}?",
            f"How would you test and validate your solution as a {request.role}?",
            f"What mistakes should be avoided while working as a {request.role}?",
            f"How would you handle errors and edge cases in a {request.role} project?",
            f"Explain a practical technical workflow used by a {request.role}?",
            f"Write code or logic for a simple feature required by a {request.role}?",
            f"How would you debug and fix a production issue as a {request.role}?",
            f"Explain how you would connect frontend, backend, and database in a {request.role} project?",
            f"How would you secure an application developed by a {request.role}?",
            f"What steps would you follow to deploy a project as a {request.role}?",
        ]

        index = 0
        while len(cleaned_questions) < request.count:
            fallback_q = fallback_questions[index % len(fallback_questions)]

            if fallback_q not in cleaned_questions:
                cleaned_questions.append(fallback_q)

            index += 1

        return QuestionResponse(
            questions=cleaned_questions[:request.count],
            model_used=GROQ_MODEL,
        )

    except Exception as e:
        print("QUESTION ERROR:", e)

        fallback_questions = [
            f"Write a practical solution for a common {request.role} problem?",
            f"Debug a real-world issue commonly faced by a {request.level} {request.role}?",
            f"Design a small project module related to {request.role} and explain its workflow?",
            f"Write or describe an implementation approach for an important {request.role} task?",
            f"How would you optimize performance in a {request.role} project?",
        ]

        while len(fallback_questions) < request.count:
            fallback_questions.append(
                f"Explain a practical technical workflow used by a {request.role}?"
            )

        return QuestionResponse(
            questions=fallback_questions[:request.count],
            model_used="fallback",
        )


@app.post("/transcribe")
async def transcribe_audio(file: UploadFile = File(...)):
    temp_audio_path = None

    try:
        audio_bytes = await file.read()

        if not audio_bytes:
            return {"transcription": ""}

        audio_in_memory = io.BytesIO(audio_bytes)
        audio_segment = AudioSegment.from_file(audio_in_memory)

        with tempfile.NamedTemporaryFile(delete=False, suffix=".mp3") as tmp:
            temp_audio_path = tmp.name
            audio_segment.export(temp_audio_path, format="mp3")

        if not WHISPER_MODEL:
            return {"transcription": ""}

        result = WHISPER_MODEL.transcribe(temp_audio_path)
        return {"transcription": result["text"].strip()}

    except Exception as e:
        print("Transcription Error:", e)
        return {"transcription": ""}

    finally:
        if temp_audio_path and os.path.exists(temp_audio_path):
            os.remove(temp_audio_path)


@app.post("/evaluate", response_model=EvaluationResponse)
async def evaluate(request: EvaluationRequest):
    try:
        if not GROQ_API_KEY:
            raise HTTPException(status_code=500, detail="GROQ_API_KEY missing in .env")

        answer_text = request.user_answer or ""
        code_text = request.user_code or ""

        if not answer_text.strip() and not code_text.strip():
            return EvaluationResponse(
                technicalScore=0,
                confidenceScore=0,
                aiFeedback="No answer submitted. Please provide a verbal answer or code solution.",
                idealAnswer="A good answer should clearly explain the concept and include a practical example.",
            )

        system_prompt = """
You are a strict technical interviewer.

Return ONLY valid JSON.

JSON format:
{
  "technicalScore": 80,
  "confidenceScore": 75,
  "aiFeedback": "feedback",
  "idealAnswer": "ideal answer"
}
"""

        user_prompt = f"""
Role: {request.role}
Level: {request.level}
Question Type: {request.question_type}

Question:
{request.question}

Candidate verbal answer:
{answer_text}

Candidate code:
{code_text}

Evaluate the candidate answer.
Give technicalScore and confidenceScore from 0 to 100.
Give short feedback and ideal answer.
"""

        response = client.chat.completions.create(
            model=GROQ_MODEL,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.3,
            response_format={"type": "json_object"},
        )

        raw_text = response.choices[0].message.content
        print("RAW GROQ EVALUATION:", raw_text)

        data = json.loads(raw_text)

        return EvaluationResponse(
            technicalScore=int(data.get("technicalScore", 70)),
            confidenceScore=int(data.get("confidenceScore", 70)),
            aiFeedback=str(
                data.get("aiFeedback", "Your answer was evaluated successfully.")
            ),
            idealAnswer=str(
                data.get(
                    "idealAnswer",
                    "A strong answer should explain the concept clearly with examples.",
                )
            ),
        )

    except Exception as e:
        print("Evaluation Error:", e)

        return EvaluationResponse(
            technicalScore=50,
            confidenceScore=50,
            aiFeedback="AI evaluation failed, but answer was received. Please try again if needed.",
            idealAnswer="A good answer should explain the concept clearly with examples.",
        )


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=AI_SERVICE_PORT)