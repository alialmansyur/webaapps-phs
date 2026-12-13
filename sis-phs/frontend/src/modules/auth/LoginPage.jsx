import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { mapMeResponse, saveAuthSession } from '../../services/auth';
import { getRoleHomePath } from '../navigation/config';
import { apiRequest, ApiError } from '../../services/api';
import { User, Lock, Activity, ChevronRight, Eye, EyeOff, ArrowLeft } from 'lucide-react';
import { IsometricSisPhsScene } from '../../components/IsometricSisPhsScene';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('reason') === 'expired'
      ? 'Sesi Anda telah berakhir (batas waktu 60 menit tercapai). Silakan login kembali.'
      : '';
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    if (isSubmitting) return

    setIsSubmitting(true)
    try {
      const response = await apiRequest('/auth/login', {
        method: 'POST',
        body: {
          username: username.trim(),
          password,
          device_name: 'frontend-web',
        },
      })

      const mappedUser = mapMeResponse(response?.user || {})
      const role = response?.user?.roles?.[0] || 'kader'
      const nextSession = {
        token: response?.token,
        expires_at: response?.expires_at,
        user: {
          ...response?.user,
          ...mappedUser,
          username: response?.user?.username,
          duty_location: response?.user?.duty_location,
        },
      }

      setError('')
      saveAuthSession(nextSession)

      navigate(getRoleHomePath(role, nextSession))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Login gagal. Periksa koneksi backend.')
    } finally {
      setIsSubmitting(false)
    }
  };

  return (
    <div className="flex min-h-screen bg-white">
      {/* Left Side: Live Isometric SIS-PHS Scene */}
      <div className="relative hidden lg:w-2/3 lg:flex">
        <IsometricSisPhsScene />
      </div>

      {/* Right Side: Login Form */}
      <div className="flex w-full items-center justify-center lg:w-1/3 p-8 sm:p-12 lg:p-16 bg-slate-50 lg:bg-white">
        <div className="w-full max-w-md rounded-[2rem] bg-white p-8 sm:p-10 lg:p-0 lg:rounded-none lg:bg-transparent shadow-xl lg:shadow-none">
          <div className="mb-8 text-center lg:text-left">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-[#115e59] mb-4 transition-colors"
            >
              <ArrowLeft size={16} />
              <span>Kembali ke Beranda</span>
            </Link>
            <div className="lg:hidden mb-5 inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-[#115e59] text-white shadow-md shadow-[#115e59]/25">
              <Activity size={32} />
            </div>
            <h1 className="mb-2 text-3xl font-black tracking-tight text-slate-800">Masuk ke SIS-PHS</h1>
            <p className="text-sm font-medium leading-6 text-slate-500">
              Platform Sistem Informasi Survei Perilaku Hidup Sehat. Gunakan akun Anda untuk mengakses dashboard dan instrumen kerja.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-5" autoComplete="off">
            <div className="space-y-4">
              <div>
                <label className="mb-2 block text-sm font-bold text-slate-700">Username</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
                    <User size={20} />
                  </div>
                  <input 
                    type="text" 
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Masukkan username"
                    className="w-full rounded-2xl bg-slate-50 lg:bg-slate-100 py-4 pl-12 pr-4 font-medium text-slate-900 placeholder-slate-400 transition-all focus:outline-none focus:ring-2 focus:ring-[#115e59] border border-slate-200 lg:border-none focus:border-[#115e59]"
                    autoComplete="off"
                    required
                  />
                </div>
              </div>
              
              <div>
                <label className="mb-2 block text-sm font-bold text-slate-700">Password</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
                    <Lock size={20} />
                  </div>
                  <input 
                    type={showPassword ? 'text' : 'password'} 
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    className="w-full rounded-2xl bg-slate-50 lg:bg-slate-100 py-4 pl-12 pr-12 font-medium text-slate-900 placeholder-slate-400 transition-all focus:outline-none focus:ring-2 focus:ring-[#115e59] border border-slate-200 lg:border-none focus:border-[#115e59]"
                    autoComplete="new-password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute inset-y-0 right-0 flex items-center pr-4 text-slate-400 transition-colors hover:text-slate-600"
                    title={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                  </button>
                </div>
              </div>
            </div>

            {error ? (
              <div className="rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-600 border border-rose-100">
                {error}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={isSubmitting}
              className={`mt-6 flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-4 text-white transition-all shadow-lg shadow-[#115e59]/20 hover:shadow-xl hover:-translate-y-0.5 cursor-pointer ${
                isSubmitting ? 'cursor-wait bg-[#115e59]/80' : 'bg-[#115e59] hover:bg-[#134e4a]'
              }`}
            >
                {isSubmitting ? (
                <>
                  <span className="h-5 w-5 rounded-full border-2 border-white/35 border-t-white animate-spin" />
                  <span className="font-bold">Memproses...</span>
                </>
              ) : (
                <>
                  <span className="font-bold">Masuk ke Sistem</span>
                  <ChevronRight size={18} />
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
