import React from 'react'
import { Routes, Route } from 'react-router-dom'
import useSocket from './hooks/useSocket'
import { ToastContainer } from 'react-toastify'
import Header from './components/Header'
import Login from './pages/Login'
import Register from './pages/Register'
import AdminLogin from './pages/AdminLogin'
import PrivateRoute from './components/PrivateRoute'
import Dashboard from './pages/Dashboard'
import Profile from './pages/Profile'
import InterviewRunner from './pages/InterviewRunner'
import SessionReview from './pages/SessionReview'
import AdminDashboard from './pages/AdminDashboard'
import NotFound from './pages/NotFound'

const App = () => {
  useSocket()

  return (
    <div className='min-h-screen bg-gray-50'>
      <Header />

      <main className='container mx-auto p-4'>
        <Routes>
          <Route path='/login' element={<Login />} />
          <Route path='/admin-login' element={<AdminLogin />} />
          <Route path='/register' element={<Register />} />

          <Route path='/' element={<PrivateRoute />}>
            <Route path='/' element={<Dashboard />} />
            <Route path='/profile' element={<Profile />} />
            <Route path='/admin' element={<AdminDashboard />} />
            <Route path='/interview/:sessionId' element={<InterviewRunner />} />
            <Route path='/review/:sessionId' element={<SessionReview />} />
          </Route>

          <Route path='*' element={<NotFound />} />
        </Routes>
      </main>

      <ToastContainer position='top-right' autoClose={3000} />
    </div>
  )
}

export default App