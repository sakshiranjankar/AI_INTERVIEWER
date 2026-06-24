# 🧠 AI Interviewer System

An AI-powered interview preparation platform that simulates real technical interviews and provides intelligent feedback using Artificial Intelligence, Speech Recognition, and Large Language Models.

---

## 📌 Project Overview

The AI Interviewer System helps students and job seekers prepare for technical interviews by generating role-based interview questions, evaluating responses, and providing detailed feedback.

The platform supports both conceptual and coding interviews, allowing users to answer questions through voice recordings or code submissions.

---

## ✨ Features

### 🔐 User Authentication

* Secure Registration and Login
* JWT-based Authentication
* Protected Routes

### 🎯 Customizable Interviews

* Select Job Role
* Choose Difficulty Level
* Choose Interview Type
* Generate AI-Based Questions

### 🎙️ Voice-Based Interviews

* Record Answers Using Microphone
* Speech-to-Text Conversion using Whisper
* Confidence Analysis

### 💻 Coding Interviews

* Integrated Monaco Code Editor
* Coding Challenges
* AI-Based Code Evaluation

### 🤖 AI Evaluation

* Question Generation using LLM
* Technical Score Calculation
* Confidence Score Calculation
* Personalized Feedback

### 📊 Performance Analytics

* Session History
* Detailed Question Analysis
* Score Tracking
* Performance Dashboard

---

## 🏗️ System Architecture

User → React Frontend → Node.js Backend → FastAPI AI Service → MongoDB

### Components

#### Frontend

Responsible for:

* User Interface
* Interview Screens
* Audio Recording
* Code Editor
* Analytics Dashboard

#### Backend

Responsible for:

* Authentication
* Session Management
* Database Operations
* API Handling

#### AI Service

Responsible for:

* Question Generation
* Speech Transcription
* Answer Evaluation
* Score Generation

#### Database

Stores:

* User Information
* Interview Sessions
* Questions
* Answers
* Feedback
* Scores

---

## 🛠️ Technology Stack

### Frontend

* React.js
* Redux Toolkit
* Tailwind CSS
* React Router
* Monaco Editor
* Chart.js

### Backend

* Node.js
* Express.js
* MongoDB
* Mongoose
* JWT
* Multer
* Bcrypt.js

### AI Service

* FastAPI
* Ollama
* Whisper
* FFmpeg
* PyDub
* Python

---

## 📂 Project Structure

```text
AI_INTERVIEWER
│
├── frontend
│
├── backend
│
├── ai-service
│
├── README.md
│
└── .gitignore
```

---

## 🚀 Installation

### Clone Repository

```bash
git clone https://github.com/sakshiranjankar/AI_INTERVIEWER.git
cd AI_INTERVIEWER
```

---

### Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

---

### Backend Setup

```bash
cd backend
npm install
npm run dev
```

---

### AI Service Setup

```bash
cd ai-service

python -m venv venv

venv\Scripts\activate

pip install -r requirements.txt

python main.py
```

---

## ⚙️ Environment Variables

### Backend (.env)

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_secret_key
NODE_ENV=development
```

### AI Service (.env)

```env
AI_SERVICE_PORT=8000
GROQ_API_KEY=your_api_key
GROQ_MODEL=llama-3.1-8b-instant
```

---

## 🔄 Workflow

1. User logs into the system.
2. User selects role and difficulty.
3. AI generates interview questions.
4. User answers using voice or code.
5. Whisper converts speech into text.
6. AI evaluates responses.
7. Feedback and scores are generated.
8. Results are stored in MongoDB.
9. Dashboard displays analytics.

---

## 📈 Future Enhancements

* Resume-Based Interview Generation
* Video Interview Support
* Real-Time Code Compilation
* Multi-Language Support
* Cloud Deployment
* Advanced Analytics Dashboard

---

## 👩‍💻 Contributors

* Sakshi Ranjankar
* Mayuri Revane

---

## 👨‍🏫 Project Guide

* Seema Bhuvan

---

## 📄 License

This project is developed for academic and learning purposes.
