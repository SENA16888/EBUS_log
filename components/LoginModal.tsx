import React, { useState } from 'react';
import { UserAccount } from '../types';
import { normalizePhone } from '../services/accessControl';
import { STAFF_DENIED_MESSAGES, type StaffSessionState } from '../services/staffAccess';
import { Loader2 } from 'lucide-react';

interface LoginModalProps {
  isOpen: boolean;
  isLoading?: boolean;
  accounts: UserAccount[];
  onLogin: (phone: string) => boolean;
  /** Phone login is a transition fallback (Phase 1B); off once the new Firestore rules are live. */
  allowPhone: boolean;
  session: StaffSessionState;
  sessionAccountMissing?: boolean;
  googleError?: string;
  onGoogleLogin: () => void;
  onSwitchGoogleAccount: () => void;
}

const GoogleMark = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen, isLoading = false, onLogin, allowPhone, session, sessionAccountMissing, googleError, onGoogleLogin, onSwitchGoogleAccount
}) => {
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const checking = session.status === 'checking' || (session.status === 'ready' && isLoading);
  const deniedMessage = session.status === 'denied'
    ? STAFF_DENIED_MESSAGES[session.reason]
    : sessionAccountMissing ? 'Email này trỏ tới một tài khoản elog đã bị xóa hoặc tắt. Nhờ admin kiểm tra trong Phân quyền.' : '';
  const signedInEmail = session.status === 'denied' || session.status === 'ready' ? session.email : '';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setError('');
    if (!normalizePhone(phone)) {
      setError('Vui lòng nhập số điện thoại.');
      return;
    }
    if (onLogin(phone)) setPhone('');
    else setError('Không tìm thấy tài khoản phù hợp.');
  };

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-[120] flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl p-6 space-y-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Đăng nhập elog</h2>
          <p className="text-sm text-slate-500">Dùng tài khoản Google có email đã được admin gắn vào tài khoản elog của bạn.</p>
        </div>

        <button
          type="button"
          onClick={onGoogleLogin}
          disabled={checking}
          className="w-full border border-slate-300 rounded-xl py-3 text-sm font-bold text-slate-700 hover:bg-slate-50 transition disabled:opacity-60 flex items-center justify-center gap-2"
        >
          {checking ? <Loader2 size={18} className="animate-spin text-slate-400" /> : <GoogleMark />}
          {checking ? 'Đang kiểm tra quyền truy cập...' : 'Đăng nhập với Google'}
        </button>

        {(deniedMessage || googleError) && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg p-3 space-y-2" role="alert">
            {signedInEmail && <p className="font-semibold">{signedInEmail}</p>}
            <p>{deniedMessage || googleError}</p>
            {signedInEmail && (
              <button type="button" onClick={onSwitchGoogleAccount} className="text-xs font-bold underline">
                Dùng tài khoản Google khác
              </button>
            )}
          </div>
        )}

        {allowPhone && (
          <form onSubmit={handleSubmit} className="space-y-3 border-t border-slate-100 pt-4">
            <p className="text-xs text-slate-500">Tạm thời vẫn đăng nhập được bằng số điện thoại trong thời gian chuyển đổi.</p>
            <div className="relative">
              <input
                type="text"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                placeholder="Số điện thoại"
                disabled={isLoading}
                className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
              />
              {isLoading && (
                <div className="absolute right-3 top-3 flex items-center">
                  <Loader2 size={18} className="animate-spin text-slate-400" />
                </div>
              )}
            </div>
            {error && <div className="text-sm text-red-600">{error}</div>}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-blue-600 text-white rounded-xl py-3 text-sm font-bold hover:bg-blue-700 transition disabled:bg-slate-300 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isLoading && <Loader2 size={16} className="animate-spin" />}
              {isLoading ? 'Đang tải dữ liệu...' : 'Đăng nhập bằng số điện thoại'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
