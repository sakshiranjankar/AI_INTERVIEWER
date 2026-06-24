import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { toast } from 'react-toastify'
import axios from 'axios'

const API_URL = 'http://localhost:5000/api/users/admin/users'

const AdminDashboard = () => {
  const [users, setUsers] = useState([])
  const [searchTerm, setSearchTerm] = useState('')

  const navigate = useNavigate()
  const { user } = useSelector((state) => state.auth)

  useEffect(() => {
    if (!user || !user.isAdmin) {
      toast.error('Admin access only')
      navigate('/')
      return
    }

    const fetchUsers = async () => {
      try {
        const config = {
          headers: {
            Authorization: `Bearer ${user.token}`,
          },
        }

        const response = await axios.get(API_URL, config)
        setUsers(response.data)
      // eslint-disable-next-line no-unused-vars
      } catch (error) {
        toast.error('Failed to load users')
      }
    }

    fetchUsers()
  }, [user, navigate])

  const filteredUsers = users.filter((item) =>
    item.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.email?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  return (
    <div className='min-h-[80vh] p-6'>
      <div className='bg-white rounded-2xl shadow-lg p-8 border border-gray-200'>
        
        <div className='flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8'>
          <div>
            <h1 className='text-4xl font-black text-gray-900 mb-2'>
              Admin Dashboard
            </h1>

            <p className='text-gray-500'>
              Manage users and monitor platform activity.
            </p>
          </div>

          <div className='w-full md:w-80'>
            <input
              type='text'
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder='Search users by name or email...'
              className='w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-teal-500 outline-none transition-all'
            />
          </div>
        </div>

        <div className='grid grid-cols-1 md:grid-cols-3 gap-6'>
          <div className='bg-teal-50 border border-teal-100 rounded-2xl p-6'>
            <h2 className='text-sm uppercase font-bold text-teal-600 mb-2'>
              Total Users
            </h2>
            <p className='text-4xl font-black text-gray-900'>{users.length}</p>
          </div>

          <div className='bg-blue-50 border border-blue-100 rounded-2xl p-6'>
            <h2 className='text-sm uppercase font-bold text-blue-600 mb-2'>
              Admin Users
            </h2>
            <p className='text-4xl font-black text-gray-900'>
              {users.filter((u) => u.isAdmin).length}
            </p>
          </div>

          <div className='bg-purple-50 border border-purple-100 rounded-2xl p-6'>
            <h2 className='text-sm uppercase font-bold text-purple-600 mb-2'>
              Normal Users
            </h2>
            <p className='text-4xl font-black text-gray-900'>
              {users.filter((u) => !u.isAdmin).length}
            </p>
          </div>
        </div>

        <div className='mt-10 bg-gray-50 rounded-2xl border border-gray-200 p-6'>
          <div className='flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-4'>
            <h2 className='text-2xl font-bold text-gray-800'>
              All Users
            </h2>

            <p className='text-sm font-bold text-gray-500'>
              Showing {filteredUsers.length} of {users.length} users
            </p>
          </div>

          <div className='overflow-x-auto'>
            <table className='w-full text-left'>
              <thead>
                <tr className='border-b'>
                  <th className='p-3'>Name</th>
                  <th className='p-3'>Email</th>
                  <th className='p-3'>Role</th>
                  <th className='p-3'>Admin</th>
                </tr>
              </thead>

              <tbody>
                {filteredUsers.map((item) => (
                  <tr key={item._id} className='border-b hover:bg-white transition-all'>
                    <td className='p-3 font-semibold'>{item.name}</td>
                    <td className='p-3'>{item.email}</td>
                    <td className='p-3'>{item.preferredRole}</td>
                    <td className='p-3'>
                      {item.isAdmin ? 'Yes' : 'No'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {filteredUsers.length === 0 && (
              <p className='text-gray-500 mt-4'>
                No users found for "{searchTerm}".
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default AdminDashboard