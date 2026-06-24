// backend/controllers/sessionController.js
import asyncHandler from "express-async-handler";
import Session from "../models/SessionModel.js";
import fetch from "node-fetch";
import fs from "fs";
import FormData from "form-data";
import path from "path";
import mongoose from "mongoose";

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://localhost:8000";

const pushSocketUpdate = (
  io,
  userId,
  sessionId,
  status,
  message,
  session = null
) => {
  if (!io || !userId) return;

  io.to(userId.toString()).emit("sessionUpdate", {
    sessionId,
    status,
    message,
    session,
  });
};

const createSession = asyncHandler(async (req, res) => {
  const { role, level, interviewType, count } = req.body;
  const userId = req.user._id;

  if (!role || !level || !interviewType || !count) {
    res.status(400);
    throw new Error("Please specify role, level, interview type, and question count.");
  }

  let session = await Session.create({
    user: userId,
    role,
    level,
    interviewType,
    status: "pending",
    questions: [],
  });

  const io = req.app.get("io");

  res.status(202).json({
    message: "Session created. Generating questions asynchronously...",
    sessionId: session._id,
    status: "processing",
  });

  (async () => {
    try {
      pushSocketUpdate(
        io,
        userId,
        session._id,
        "AI_GENERATING_QUESTIONS",
        `Generating ${count} questions for ${role}...`
      );

      const aiResponse = await fetch(`${AI_SERVICE_URL}/generate-questions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          level,
          count,
          interview_type: interviewType,
        }),
      });

      if (!aiResponse.ok) {
        const errorBody = await aiResponse.text();
        throw new Error(`AI Service error: ${aiResponse.status} - ${errorBody}`);
      }

      const aiData = await aiResponse.json();

      const codingCount =
        interviewType === "coding-mix" ? Math.floor(Number(count) * 0.2) : 0;

      const questionsArray = (aiData.questions || []).map((qText, index) => ({
        questionText: qText,
        questionType: index < codingCount ? "coding" : "oral",
        isEvaluated: false,
        isSubmitted: false,
        technicalScore: 0,
        confidenceScore: 0,
        aiFeedback: "",
        idealAnswer: "",
        userAnswerText: "",
        userSubmittedCode: "",
      }));

      session.questions = questionsArray;
      session.status = "in-progress";
      await session.save();

      pushSocketUpdate(
        io,
        userId,
        session._id,
        "QUESTIONS_READY",
        "Questions generated successfully. Starting session.",
        session
      );
    } catch (error) {
      console.error(`Session Creation Failure for ${session._id}:`, error.message);

      session.status = "failed";
      await session.save();

      pushSocketUpdate(
        io,
        userId,
        session._id,
        "GENERATION_FAILED",
        `Question generation failed. Reason: ${error.message}.`
      );
    }
  })();
});

const getSessions = asyncHandler(async (req, res) => {
  const sessions = await Session.find({ user: req.user._id })
    .sort({ createdAt: -1 })
    .select("-questions.userAnswerText -questions.userSubmittedCode");

  res.json(sessions);
});

const getSessionById = asyncHandler(async (req, res) => {
  const session = await Session.findOne({
    _id: req.params.id,
    user: req.user._id,
  });

  if (!session) {
    res.status(404);
    throw new Error("Session not found or user unauthorized.");
  }

  res.json(session);
});

const deleteSession = asyncHandler(async (req, res) => {
  const session = await Session.findById(req.params.id);

  if (!session) {
    res.status(404);
    throw new Error("Session not found");
  }

  if (session.user.toString() !== req.user._id.toString()) {
    res.status(401);
    throw new Error("Not authorized");
  }

  await session.deleteOne();

  res.status(200).json({ id: req.params.id });
});

const calculateOverallScore = async (sessionId) => {
  if (!mongoose.Types.ObjectId.isValid(sessionId)) {
    return {
      overallScore: 0,
      avgTechnical: 0,
      avgConfidence: 0,
    };
  }

  const results = await Session.aggregate([
    {
      $match: {
        _id: new mongoose.Types.ObjectId(sessionId),
      },
    },
    {
      $unwind: {
        path: "$questions",
        preserveNullAndEmptyArrays: true,
      },
    },
    {
      $group: {
        _id: "$_id",
        avgTechnical: {
          $avg: {
            $cond: [
              { $eq: ["$questions.isEvaluated", true] },
              { $ifNull: ["$questions.technicalScore", 0] },
              0,
            ],
          },
        },
        avgConfidence: {
          $avg: {
            $cond: [
              { $eq: ["$questions.isEvaluated", true] },
              { $ifNull: ["$questions.confidenceScore", 0] },
              0,
            ],
          },
        },
      },
    },
    {
      $project: {
        _id: 0,
        overallScore: {
          $round: [{ $avg: ["$avgTechnical", "$avgConfidence"] }, 0],
        },
        avgTechnical: {
          $round: ["$avgTechnical", 0],
        },
        avgConfidence: {
          $round: ["$avgConfidence", 0],
        },
      },
    },
  ]);

  return (
    results[0] || {
      overallScore: 0,
      avgTechnical: 0,
      avgConfidence: 0,
    }
  );
};

const evaluateAnswerAsync = async (
  io,
  userId,
  sessionId,
  questionIndex,
  audioFilePath = null,
  code = null
) => {
  let transcription = "";
  const questionIdx =
    typeof questionIndex === "string" ? parseInt(questionIndex, 10) : questionIndex;

  const session = await Session.findById(sessionId);

  if (!session) return;

  if (session.status === "completed") return;

  const question = session.questions[questionIdx];

  if (!question) {
    pushSocketUpdate(
      io,
      userId,
      sessionId,
      "EVALUATION_FAILED",
      `Q${questionIdx + 1} not found.`,
      null
    );
    return;
  }

  if (audioFilePath) {
    try {
      if (!fs.existsSync(audioFilePath)) {
        throw new Error(`Audio file not found: ${audioFilePath}`);
      }

      pushSocketUpdate(
        io,
        userId,
        sessionId,
        "AI_TRANSCRIBING",
        `Transcribing audio for Q${questionIdx + 1}...`
      );

      const formData = new FormData();
      formData.append("file", fs.createReadStream(audioFilePath));

      const transResponse = await fetch(`${AI_SERVICE_URL}/transcribe`, {
        method: "POST",
        body: formData,
        headers: formData.getHeaders(),
      });

      if (!transResponse.ok) {
        const errorText = await transResponse.text();
        throw new Error(
          `Transcription service failed: ${transResponse.status} ${errorText}`
        );
      }

      const transData = await transResponse.json();
      transcription = transData.transcription || "";
    } catch (error) {
      console.error(`Transcription Error: ${error.message}`);
      transcription = "";
    } finally {
      if (audioFilePath && fs.existsSync(audioFilePath)) {
        fs.unlinkSync(audioFilePath);
      }
    }
  }

  try {
    pushSocketUpdate(
      io,
      userId,
      sessionId,
      "AI_EVALUATING",
      `AI is analyzing Q${questionIdx + 1}...`
    );

    const evalResponse = await fetch(`${AI_SERVICE_URL}/evaluate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: question.questionText,
        question_type: question.questionType,
        role: session.role,
        level: session.level,
        user_answer: transcription,
        user_code: code || "",
      }),
    });

    if (!evalResponse.ok) {
      const errorText = await evalResponse.text();
      throw new Error(`AI Evaluation service failed: ${evalResponse.status} ${errorText}`);
    }

    const evalData = await evalResponse.json();

    question.userAnswerText = transcription;
    question.userSubmittedCode = code || "";
    question.technicalScore = Number(evalData.technicalScore) || 0;
    question.confidenceScore = Number(evalData.confidenceScore) || 0;
    question.aiFeedback = evalData.aiFeedback || "No feedback generated.";
    question.idealAnswer = evalData.idealAnswer || "No ideal answer generated.";
    question.isEvaluated = true;

    const allQuestionsEvaluated = session.questions.every((q) => q.isEvaluated);

    await session.save();

    if (allQuestionsEvaluated) {
      const scoreSummary = await calculateOverallScore(sessionId);

      session.overallScore = scoreSummary.overallScore || 0;
      session.metrics = {
        avgTechnical: scoreSummary.avgTechnical || 0,
        avgConfidence: scoreSummary.avgConfidence || 0,
      };
      session.status = "completed";
      session.endTime = session.endTime || new Date();

      await session.save();

      pushSocketUpdate(
        io,
        userId,
        sessionId,
        "SESSION_COMPLETED",
        "Scores finalized.",
        session
      );
    } else {
      pushSocketUpdate(
        io,
        userId,
        sessionId,
        "EVALUATION_COMPLETE",
        `Feedback for Q${questionIdx + 1} is ready!`,
        session
      );
    }
  } catch (error) {
    console.error(`Evaluation Error: ${error.message}`);

    const latestSession = await Session.findById(sessionId);

    if (latestSession && latestSession.status !== "completed") {
      const latestQuestion = latestSession.questions[questionIdx];

      if (latestQuestion) {
        latestQuestion.isEvaluated = true;
        latestQuestion.technicalScore = 0;
        latestQuestion.confidenceScore = 0;
        latestQuestion.aiFeedback = `Evaluation failed: ${error.message}`;
        latestQuestion.idealAnswer =
          "A good answer should explain the concept clearly with examples.";

        await latestSession.save();
      }
    }

    pushSocketUpdate(
      io,
      userId,
      sessionId,
      "EVALUATION_FAILED",
      `Evaluation failed: ${error.message}`,
      latestSession || session
    );
  }
};

const submitAnswer = asyncHandler(async (req, res) => {
  const sessionId = req.params.id;
  const { questionIndex, code } = req.body;
  const userId = req.user._id;

  const session = await Session.findById(sessionId);

  if (!session || session.user.toString() !== userId.toString()) {
    res.status(404);
    throw new Error("Session not found or user unauthorized.");
  }

  if (session.status === "completed") {
    res.status(400);
    throw new Error("This interview is already completed.");
  }

  const questionIdx = parseInt(questionIndex, 10);

  if (Number.isNaN(questionIdx)) {
    res.status(400);
    throw new Error("Invalid question index.");
  }

  const question = session.questions[questionIdx];

  if (!question) {
    res.status(400);
    throw new Error(`Question at index ${questionIdx} not found.`);
  }

  let audioFilePath = null;

  if (req.file) {
    audioFilePath = path.resolve(req.file.path);
  }

  const codeSubmission = code || null;

  if (!audioFilePath && !codeSubmission) {
    res.status(400);
    throw new Error("Please provide audio or code answer.");
  }

  question.isSubmitted = true;
  question.userSubmittedCode = codeSubmission || question.userSubmittedCode || "";

  await session.save();

  res.status(202).json({
    message: "Answer received. Processing asynchronously...",
    status: "received",
  });

  const io = req.app.get("io");

  evaluateAnswerAsync(
    io,
    userId,
    sessionId,
    questionIdx,
    audioFilePath,
    codeSubmission
  );
});

const endSession = asyncHandler(async (req, res) => {
  const sessionId = req.params.id;
  const userId = req.user._id;

  if (!mongoose.Types.ObjectId.isValid(sessionId)) {
    res.status(400);
    throw new Error("Invalid session id.");
  }

  const session = await Session.findById(sessionId);

  if (!session || session.user.toString() !== userId.toString()) {
    res.status(404);
    throw new Error("Session not found or user unauthorized.");
  }

  if (!Array.isArray(session.questions)) {
    session.questions = [];
  }

  session.questions.forEach((q) => {
    if (!q.isSubmitted) {
      q.isSubmitted = true;
      q.isEvaluated = true;
      q.technicalScore = 0;
      q.confidenceScore = 0;
      q.userAnswerText = q.userAnswerText || "";
      q.userSubmittedCode = q.userSubmittedCode || "";
      q.aiFeedback = "Question was not answered before finishing the interview.";
      q.idealAnswer =
        "A good answer should explain the concept clearly with examples.";
    }

    if (q.isSubmitted && !q.isEvaluated) {
      q.isEvaluated = true;
      q.technicalScore = q.technicalScore || 0;
      q.confidenceScore = q.confidenceScore || 0;
      q.aiFeedback =
        q.aiFeedback || "Answer submitted but AI evaluation was not completed.";
      q.idealAnswer =
        q.idealAnswer || "A good answer should explain the concept clearly with examples.";
    }
  });

  session.status = "completed";
  session.endTime = new Date();

  await session.save();

  const scoreSummary = await calculateOverallScore(sessionId);

  session.overallScore = scoreSummary.overallScore || 0;
  session.metrics = {
    avgTechnical: scoreSummary.avgTechnical || 0,
    avgConfidence: scoreSummary.avgConfidence || 0,
  };

  await session.save();

  const io = req.app.get("io");

  pushSocketUpdate(
    io,
    userId,
    sessionId,
    "SESSION_COMPLETED",
    "Interview session completed.",
    session
  );

  res.status(200).json(session);
});

export {
  createSession,
  getSessionById,
  getSessions,
  submitAnswer,
  endSession,
  calculateOverallScore,
  deleteSession,
};