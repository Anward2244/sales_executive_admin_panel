import { useState, useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { getDefaultRouteForRole } from '@/utils/rbac';
import {
  FiMail,
  FiLock,
  FiArrowRight,
  FiAlertCircle,
  FiCheckCircle,
  FiLoader,
  FiSun,
  FiMoon,
  FiUser,
  FiPhone,
  FiKey,
  FiArrowLeft,
  FiEye,
  FiEyeOff,
  FiShield,
  FiRefreshCw
} from 'react-icons/fi';
import whatnotLoginFullDark from '@/assets/whatnot_login_full_dark.png';
import whatnotLoginFullLight from '@/assets/whatnot_login_full_light.png';
import whatnotLogoLight from '@/assets/whatnot_logo_light.png';
import whatnotLogoDark from '@/assets/whatnot_logo_dark.png';

const RESEND_COOLDOWN_SECONDS = 45;

const INPUT_CLASS =
  'w-full pl-9 pr-3 py-2 rounded-xl focus:outline-none focus:ring-2 backdrop-blur-md transform-gpu transition-all duration-300 text-xs sm:text-sm bg-white dark:bg-black/20 border border-slate-200/90 dark:border-white/10 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:ring-blue-500/30 dark:focus:ring-blue-600/50 focus:border-blue-500 focus:bg-white dark:focus:bg-black/40 shadow-xs dark:shadow-inner';

const Login = () => {
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register' | 'forgot' | 'reset'
  const [loginMethod, setLoginMethod] = useState('password'); // 'password' | 'otp'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Login OTP states
  const [loginOtp, setLoginOtp] = useState('');
  const [loginOtpSent, setLoginOtpSent] = useState(false);
  const [loginOtpCooldown, setLoginOtpCooldown] = useState(0);

  // Register & Register OTP states
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [registerOtp, setRegisterOtp] = useState('');
  const [registerOtpSent, setRegisterOtpSent] = useState(false);
  const [registerOtpCooldown, setRegisterOtpCooldown] = useState(0);
  const [registerEmailVerified, setRegisterEmailVerified] = useState(false);
  const [verificationToken, setVerificationToken] = useState('');

  // Reset Password states
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [inputsUnlocked, setInputsUnlocked] = useState(false);

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const {
    login,
    sendLoginOtp,
    verifyLoginOtp,
    sendRegisterOtp,
    verifyRegisterOtp,
    register,
    forgotPassword,
    resetPassword,
    user
  } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  const isRegisterMode = authMode === 'register';
  const isForgotMode = authMode === 'forgot';
  const isResetMode = authMode === 'reset';

  useEffect(() => {
    if (loginOtpCooldown <= 0) return;
    const timer = setTimeout(() => setLoginOtpCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(timer);
  }, [loginOtpCooldown]);

  useEffect(() => {
    if (registerOtpCooldown <= 0) return;
    const timer = setTimeout(() => setRegisterOtpCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(timer);
  }, [registerOtpCooldown]);

  // If already logged in, redirect to role home route
  if (user) {
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
  }

  const switchMode = (nextMode) => {
    setAuthMode(nextMode);
    setEmail('');
    setPassword('');
    setFirstName('');
    setLastName('');
    setPhone('');
    setResetToken('');
    setNewPassword('');
    setShowPassword(false);
    setShowNewPassword(false);
    setInputsUnlocked(false);
    setError('');
    setSuccessMsg('');
    setLoginOtpSent(false);
    setLoginOtp('');
    setRegisterOtpSent(false);
    setRegisterOtp('');
    setRegisterEmailVerified(false);
    setVerificationToken('');
  };

  const handleSendLoginOtp = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter your email address first.');
      return;
    }
    setError('');
    setSuccessMsg('');
    setIsLoading(true);
    try {
      const res = await sendLoginOtp(trimmedEmail);
      setLoginOtpSent(true);
      setLoginOtp('');
      setLoginOtpCooldown(RESEND_COOLDOWN_SECONDS);
      setSuccessMsg(res?.message || `6-digit login OTP sent to ${trimmedEmail}. Valid for 5 minutes.`);
    } catch (err) {
      console.error('Send login OTP error:', err);
      setError(err.response?.data?.message || err.response?.data?.error || 'Failed to send login OTP.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendRegisterOtp = async () => {
    const trimmedEmail = email.trim();
    const trimmedFirstName = firstName.trim();
    if (!trimmedFirstName) {
      setError('Please enter your first name before requesting an OTP.');
      return;
    }
    if (!trimmedEmail) {
      setError('Please enter your email address.');
      return;
    }
    setError('');
    setSuccessMsg('');
    setIsLoading(true);
    try {
      const res = await sendRegisterOtp({ email: trimmedEmail, firstName: trimmedFirstName });
      setRegisterOtpSent(true);
      setRegisterOtp('');
      setRegisterOtpCooldown(RESEND_COOLDOWN_SECONDS);
      setSuccessMsg(res?.message || `6-digit verification OTP sent to ${trimmedEmail}. Valid for 10 minutes.`);
    } catch (err) {
      console.error('Send register OTP error:', err);
      setError(err.response?.data?.message || err.response?.data?.error || 'Failed to send verification OTP.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyRegisterOtp = async () => {
    const trimmedEmail = email.trim();
    const trimmedOtp = registerOtp.trim();
    if (!/^\d{6}$/.test(trimmedOtp)) {
      setError('Please enter the 6-digit numeric OTP.');
      return;
    }
    setError('');
    setSuccessMsg('');
    setIsLoading(true);
    try {
      const res = await verifyRegisterOtp({ email: trimmedEmail, otp: trimmedOtp });
      const token =
        res?.verificationToken ||
        res?.data?.verificationToken ||
        res?.token ||
        res?.data?.token ||
        '';
      setVerificationToken(token);
      setRegisterEmailVerified(true);
      setSuccessMsg(res?.message || 'Email verified! Complete your registration details below.');
    } catch (err) {
      console.error('Verify register OTP error:', err);
      setError(err.response?.data?.message || err.response?.data?.error || 'Invalid or expired OTP.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (authMode === 'login' && loginMethod === 'otp') {
      if (!loginOtpSent) {
        await handleSendLoginOtp();
        return;
      }
      const trimmedOtp = loginOtp.trim();
      if (!/^\d{6}$/.test(trimmedOtp)) {
        setError('Please enter the 6-digit numeric OTP.');
        return;
      }
      setIsLoading(true);
      try {
        await verifyLoginOtp(email.trim(), trimmedOtp);
      } catch (err) {
        console.error('Verify login OTP error:', err);
        setError(err.response?.data?.message || err.response?.data?.error || 'Invalid or expired login OTP.');
      } finally {
        setIsLoading(false);
      }
      return;
    }

    if (authMode === 'register') {
      if (!firstName.trim() || !lastName.trim()) {
        setError('First name and last name are required.');
        return;
      }
      if (!email.trim()) {
        setError('Email address is required.');
        return;
      }
      if (!phone.trim() || phone.trim().length < 10) {
        setError('Please enter a valid phone number.');
        return;
      }
      const strongPasswordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
      if (!strongPasswordRegex.test(password)) {
        setError('Password must be at least 8 characters and include uppercase, lowercase, and a number.');
        return;
      }
    }

    setIsLoading(true);
    try {
      if (authMode === 'register') {
        let activeVerificationToken = verificationToken;

        if (!registerEmailVerified) {
          if (!registerOtpSent) {
            const otpRes = await sendRegisterOtp({ email: email.trim(), firstName: firstName.trim() });
            setRegisterOtpSent(true);
            setRegisterOtp('');
            setRegisterOtpCooldown(RESEND_COOLDOWN_SECONDS);
            setSuccessMsg(
              otpRes?.message || `6-digit verification OTP sent to ${email.trim()}. Enter it below to complete signup.`
            );
            return;
          }

          const trimmedOtp = registerOtp.trim();
          if (!/^\d{6}$/.test(trimmedOtp)) {
            setError('Please enter the 6-digit email verification OTP.');
            return;
          }

          const verifyRes = await verifyRegisterOtp({ email: email.trim(), otp: trimmedOtp });
          activeVerificationToken =
            verifyRes?.verificationToken ||
            verifyRes?.data?.verificationToken ||
            verifyRes?.token ||
            verifyRes?.data?.token ||
            '';
          setVerificationToken(activeVerificationToken);
          setRegisterEmailVerified(true);
        }

        const res = await register({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.trim(),
          password,
          phone: phone.trim(),
          ...(registerOtp.trim() ? { otp: registerOtp.trim() } : {}),
          ...(activeVerificationToken ? { verificationToken: activeVerificationToken } : {})
        });
        const tokens = res?.data?.tokens || res?.tokens || {};
        const signedInImmediately = Boolean(tokens.accessToken || res?.token || res?.data?.token);
        if (!signedInImmediately) {
          setSuccessMsg(
            res?.message ||
              'Registration submitted! Your Sales Executive account is pending Admin approval before sign-in.'
          );
          setPassword('');
          setRegisterOtp('');
          setRegisterOtpSent(false);
          setRegisterEmailVerified(false);
          setVerificationToken('');
          setAuthMode('login');
          setLoginMethod('password');
        }
      } else if (authMode === 'login') {
        await login(email.trim(), password);
      } else if (authMode === 'forgot') {
        const res = await forgotPassword(email.trim());
        const devToken = res?.data?.devResetToken;
        if (devToken) {
          setResetToken(devToken);
        }
        setSuccessMsg(res?.message || 'Password reset instructions dispatched. Please enter your reset token below.');
        setAuthMode('reset');
      } else if (authMode === 'reset') {
        const res = await resetPassword({
          email: email.trim(),
          resetToken: resetToken.trim(),
          newPassword
        });
        setSuccessMsg(res?.message || 'Password reset successfully! Please sign in with your new password.');
        setPassword('');
        setResetToken('');
        setNewPassword('');
        setAuthMode('login');
      }
    } catch (err) {
      console.error('Auth error:', err);
      setError(
        err.response?.data?.message ||
          err.response?.data?.error ||
          (authMode === 'register'
            ? 'Registration failed. Please try again.'
            : authMode === 'forgot'
              ? 'Failed to send reset instructions. Please check email address.'
              : authMode === 'reset'
                ? 'Failed to reset password. Please check your token.'
                : 'Invalid email or password. Please try again.')
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className={`h-screen w-full flex font-sans overflow-hidden relative transition-colors duration-300 ${
        isDark ? 'panel-bg-dark text-slate-300' : 'panel-bg-light text-slate-700'
      }`}
    >
      {/* Full Background Wallpaper */}
      <div className="absolute inset-0 w-full h-full z-0 overflow-hidden select-none pointer-events-none">
        <img
          src={isDark ? whatnotLoginFullDark : whatnotLoginFullLight}
          alt="Whatnot Sales Commerce Platform"
          className="w-full h-full object-cover object-left lg:object-center transition-all duration-700"
          style={{
            maskImage: 'linear-gradient(to right, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 40%, rgba(0,0,0,0.8) 55%, rgba(0,0,0,0) 85%)',
            WebkitMaskImage:
              'linear-gradient(to right, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 40%, rgba(0,0,0,0.8) 55%, rgba(0,0,0,0) 85%)'
          }}
          fetchPriority="high"
          loading="eager"
          decoding="async"
        />
      </div>

      {/* Floating Theme Switcher */}
      <div className="absolute top-5 right-5 z-50">
        <button
          type="button"
          onClick={toggleTheme}
          className="flex items-center gap-2 px-3.5 py-2 rounded-xl border backdrop-blur-md text-xs font-semibold cursor-pointer transition-all duration-200 shadow-md bg-white/90 hover:bg-white border-slate-200 text-slate-700 shadow-slate-500/10 dark:bg-slate-900/80 dark:hover:bg-slate-800 dark:border-white/10 dark:text-slate-200 dark:shadow-black/40 active:scale-95"
          title={`Switch to ${isDark ? 'Light' : 'Dark'} mode`}
          aria-label="Toggle theme"
        >
          {isDark ? (
            <>
              <FiSun className="w-4 h-4 text-amber-400" />
              <span className="hidden sm:inline">Light Mode</span>
            </>
          ) : (
            <>
              <FiMoon className="w-4 h-4 text-indigo-600" />
              <span className="hidden sm:inline">Dark Mode</span>
            </>
          )}
        </button>
      </div>

      {/* Main Viewport Content */}
      <div className="relative z-10 w-full h-full flex flex-col lg:flex-row items-stretch">
        <div className="hidden lg:flex lg:w-1/2 h-full items-center justify-center pointer-events-none" />

        <div className="w-full lg:w-1/2 h-full flex flex-col items-center overflow-y-auto relative px-4 sm:px-6 py-4 sm:py-6">
          <div
            className={`relative w-full ${
              isRegisterMode || isResetMode
                ? 'max-w-[450px] my-auto p-4 sm:p-5.5'
                : 'max-w-[380px] my-auto p-4 sm:p-6'
            } bg-white/40 dark:bg-slate-900/50 backdrop-blur-lg border border-slate-200/80 dark:border-white/10 transform-gpu shadow-2xl dark:shadow-black/50 rounded-2xl sm:rounded-3xl z-10 transition-all duration-300 shrink-0`}
          >
            {/* Branding */}
            <div className="flex flex-col items-center justify-center mb-2.5 sm:mb-3">
              <img
                src={isDark ? whatnotLogoDark : whatnotLogoLight}
                alt="Whatnot Sales Logo"
                className="h-12 sm:h-13 w-auto object-contain transition-opacity duration-300"
              />
              <p className="text-slate-500 dark:text-slate-400 text-xs mt-1 font-medium text-center">
                {isRegisterMode
                  ? 'Create your Sales Executive account (OTP verified & pending Admin approval)'
                  : isForgotMode
                    ? 'Enter your email to receive password reset instructions.'
                    : isResetMode
                      ? 'Enter your reset token and your new password.'
                      : loginMethod === 'otp'
                        ? 'Passwordless sign in with a 6-digit email OTP.'
                        : 'Welcome back, please LogIn to your account.'}
              </p>
            </div>

            {/* Mode Switcher Tabs / Back Link */}
            {!isForgotMode && !isResetMode ? (
              <div className="flex p-1 mb-2.5 sm:mb-3 rounded-xl bg-slate-100/90 dark:bg-white/5 border border-slate-200/80 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    authMode === 'login'
                      ? 'bg-white dark:bg-white/15 text-blue-600 dark:text-white shadow-xs border border-slate-200/60 dark:border-transparent'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    authMode === 'register'
                      ? 'bg-white dark:bg-white/15 text-blue-600 dark:text-white shadow-xs border border-slate-200/60 dark:border-transparent'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  Self Registration
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between mb-2.5 sm:mb-3 px-1">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                  {isForgotMode ? 'Forgot Password' : 'Reset Password'}
                </span>
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="flex items-center text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  <FiArrowLeft className="mr-1 text-xs" /> Back to Sign In
                </button>
              </div>
            )}

            {/* Login Method Toggle (Password vs Email OTP) */}
            {authMode === 'login' && (
              <div className="flex items-center justify-center gap-1.5 mb-3">
                <button
                  type="button"
                  onClick={() => {
                    setLoginMethod('password');
                    setLoginOtpSent(false);
                    setLoginOtp('');
                    setPassword('');
                    setInputsUnlocked(false);
                    setError('');
                    setSuccessMsg('');
                  }}
                  className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    loginMethod === 'password'
                      ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-500/40 text-blue-600 dark:text-blue-300'
                      : 'bg-transparent border-slate-200/80 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                  }`}
                >
                  <FiLock className="text-xs" />
                  <span>Password</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginMethod('otp');
                    setPassword('');
                    setLoginOtpSent(false);
                    setLoginOtp('');
                    setInputsUnlocked(false);
                    setError('');
                    setSuccessMsg('');
                  }}
                  className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    loginMethod === 'otp'
                      ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-500/40 text-blue-600 dark:text-blue-300'
                      : 'bg-transparent border-slate-200/80 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                  }`}
                >
                  <FiShield className="text-xs" />
                  <span>Email OTP</span>
                </button>
              </div>
            )}

            {/* Success State */}
            {successMsg && (
              <div className="flex items-center bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-200 dark:border-emerald-500/50 text-emerald-800 dark:text-emerald-200 p-2.5 rounded-xl mb-2.5 text-xs font-semibold">
                <FiCheckCircle className="text-base mr-2 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* Error State */}
            {error && (
              <div className="flex items-center bg-rose-50 dark:bg-rose-500/20 border border-rose-200 dark:border-rose-500/50 text-rose-700 dark:text-rose-200 p-2.5 rounded-xl mb-2.5 text-xs font-semibold animate-pulse">
                <FiAlertCircle className="text-base mr-2 shrink-0 text-rose-600 dark:text-rose-400" />
                <span>{error}</span>
              </div>
            )}

            <form
              key={`${authMode}-${loginMethod}`}
              onSubmit={handleSubmit}
              autoComplete="off"
              className={isRegisterMode || isResetMode ? 'space-y-2 sm:space-y-2.5' : 'space-y-2.5'}
            >
              {/* Registration Name Fields */}
              {isRegisterMode && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-0.5">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 ml-1">
                      First Name
                    </label>
                    <div className="relative group">
                      <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none z-10">
                        <FiUser className="text-slate-400 dark:text-slate-500 group-focus-within:text-blue-600 dark:group-focus-within:text-blue-400 transition-colors text-sm" />
                      </div>
                      <input
                        type="text"
                        id="firstName"
                        name="auth_first_name"
                        autoComplete="off"
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        onFocus={() => setInputsUnlocked(true)}
                        readOnly={!inputsUnlocked}
                        disabled={registerOtpSent || registerEmailVerified}
                        className={`${INPUT_CLASS} disabled:opacity-70`}
                        placeholder="First name"
                        required={isRegisterMode}
                      />
                    </div>
                  </div>

                  <div className="space-y-0.5">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 ml-1">
                      Last Name
                    </label>
                    <div className="relative group">
                      <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none z-10">
                        <FiUser className="text-slate-400 dark:text-slate-500 group-focus-within:text-blue-600 dark:group-focus-within:text-blue-400 transition-colors text-sm" />
                      </div>
                      <input
                        type="text"
                        id="lastName"
                        name="auth_last_name"
                        autoComplete="off"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        onFocus={() => setInputsUnlocked(true)}
                        readOnly={!inputsUnlocked}
                        className={INPUT_CLASS}
                        placeholder="Last name"
                        required={isRegisterMode}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Email Input (All modes) */}
              <div className="space-y-0.5">
                <div className="flex items-center justify-between ml-1">
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    Email Address
                  </label>
                  {isRegisterMode && registerEmailVerified && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                      <FiCheckCircle className="text-[11px]" /> Verified
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative group flex-1">
                    <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none z-10">
                      <FiMail className="text-slate-400 dark:text-slate-500 group-focus-within:text-blue-600 dark:group-focus-within:text-blue-400 transition-colors text-sm" />
                    </div>
                    <input
                      type="email"
                      id="email"
                      name="auth_email"
                      autoComplete="off"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      onFocus={() => setInputsUnlocked(true)}
                      readOnly={!inputsUnlocked}
                      disabled={
                        (authMode === 'login' && loginMethod === 'otp' && loginOtpSent) ||
                        (isRegisterMode && (registerOtpSent || registerEmailVerified))
                      }
                      className={`${INPUT_CLASS} disabled:opacity-70`}
                      placeholder="Enter your email"
                      required
                    />
                  </div>
                  {isRegisterMode && !registerEmailVerified && !registerOtpSent && (
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={handleSendRegisterOtp}
                      className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shrink-0 cursor-pointer transition-colors disabled:opacity-50"
                    >
                      Send OTP
                    </button>
                  )}
                </div>
              </div>

              {/* Login Email OTP Input */}
              {authMode === 'login' && loginMethod === 'otp' && loginOtpSent && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between ml-1">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      6-Digit Email OTP
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setLoginOtpSent(false);
                        setLoginOtp('');
                        setError('');
                        setSuccessMsg('');
                      }}
                      className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Change Email
                    </button>
                  </div>
                  <div className="relative group">
                    <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none z-10">
                      <FiShield className="text-slate-400 dark:text-slate-500 group-focus-within:text-blue-600 dark:group-focus-within:text-blue-400 transition-colors text-sm" />
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={loginOtp}
                      onChange={(e) => setLoginOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      className={`${INPUT_CLASS} font-mono tracking-[0.25em] text-center font-bold`}
                      placeholder="Enter 6-digit OTP"
                      required
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] px-1">
                    <span className="text-slate-500 dark:text-slate-400">Expires in 5 minutes</span>
                    <button
                      type="button"
                      disabled={loginOtpCooldown > 0 || isLoading}
                      onClick={handleSendLoginOtp}
                      className="inline-flex items-center gap-1 font-bold text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
                    >
                      <FiRefreshCw className="text-[10px]" />
                      <span>{loginOtpCooldown > 0 ? `Resend in ${loginOtpCooldown}s` : 'Resend OTP'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Registration Email OTP Input (Inline when OTP sent) */}
              {isRegisterMode && !registerEmailVerified && registerOtpSent && (
                <div className="space-y-1.5 pt-0.5 p-2.5 rounded-xl bg-blue-500/5 border border-blue-500/20">
                  <div className="flex items-center justify-between ml-0.5">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      6-Digit Email Verification OTP
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setRegisterOtpSent(false);
                        setRegisterOtp('');
                        setError('');
                        setSuccessMsg('');
                      }}
                      className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Change Email
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="relative group flex-1">
                      <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none z-10">
                        <FiShield className="text-slate-400 dark:text-slate-500 group-focus-within:text-blue-600 dark:group-focus-within:text-blue-400 transition-colors text-sm" />
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={registerOtp}
                        onChange={(e) => setRegisterOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        className={`${INPUT_CLASS} font-mono tracking-[0.25em] text-center font-bold`}
                        placeholder="Enter 6-digit OTP"
                        required
                      />
                    </div>
                    <button
                      type="button"
                      disabled={isLoading || registerOtp.trim().length !== 6}
                      onClick={handleVerifyRegisterOtp}
                      className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shrink-0 cursor-pointer transition-colors disabled:opacity-50"
                    >
                      Verify
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[11px] px-0.5">
                    <span className="text-slate-500 dark:text-slate-400">Expires in 10 minutes</span>
                    <button
                      type="button"
                      disabled={registerOtpCooldown > 0 || isLoading}
                      onClick={handleSendRegisterOtp}
                      className="inline-flex items-center gap-1 font-bold text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
                    >
                      <FiRefreshCw className="text-[10px]" />
                      <span>{registerOtpCooldown > 0 ? `Resend in ${registerOtpCooldown}s` : 'Resend OTP'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Registration Phone Number (Always visible in Register mode) */}
              {isRegisterMode && (
                <div className="space-y-0.5">
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 ml-1">
                    Phone Number
                  </label>
                  <div className="relative group">
                    <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none z-10">
                      <FiPhone className="text-slate-400 dark:text-slate-500 group-focus-within:text-blue-600 dark:group-focus-within:text-blue-400 transition-colors text-sm" />
                    </div>
                    <input
                      type="tel"
                      id="phone"
                      name="auth_phone"
                      autoComplete="off"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      onFocus={() => setInputsUnlocked(true)}
                      readOnly={!inputsUnlocked}
                      className={INPUT_CLASS}
                      placeholder="Enter phone number"
                      required
                    />
                  </div>
                </div>
              )}

              {/* Password Input (Password Login & Register mode) */}
              {((authMode === 'login' && loginMethod === 'password') || authMode === 'register') && (
                <div className="space-y-0.5">
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 ml-1">
                    Password
                  </label>
                  <div className="relative group">
                    <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none z-10">
                      <FiLock className="text-slate-400 dark:text-slate-500 group-focus-within:text-blue-600 dark:group-focus-within:text-blue-400 transition-colors text-sm" />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      id="password"
                      name="auth_secret"
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onFocus={() => setInputsUnlocked(true)}
                      readOnly={!inputsUnlocked}
                      className="w-full pl-9 pr-9 py-2 rounded-xl focus:outline-none focus:ring-2 backdrop-blur-md transform-gpu transition-all duration-300 text-xs sm:text-sm bg-white dark:bg-black/20 border border-slate-200/90 dark:border-white/10 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:ring-blue-500/30 dark:focus:ring-blue-600/50 focus:border-blue-500 focus:bg-white dark:focus:bg-black/40 shadow-xs dark:shadow-inner"
                      placeholder="Enter your password"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
                      title={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <FiEyeOff className="text-sm" /> : <FiEye className="text-sm" />}
                    </button>
                  </div>
                  {authMode === 'register' && (
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 ml-1 pt-0.5">
                      Min 8 chars with uppercase, lowercase, and a number.
                    </p>
                  )}
                  {authMode === 'login' && (
                    <div className="flex justify-end pt-0.5">
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        Forgot Password?
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Reset Password Extra Fields */}
              {isResetMode && (
                <>
                  <div className="space-y-0.5">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 ml-1">
                      Reset Token
                    </label>
                    <div className="relative group">
                      <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none z-10">
                        <FiKey className="text-slate-400 dark:text-slate-500 group-focus-within:text-blue-600 dark:group-focus-within:text-blue-400 transition-colors text-sm" />
                      </div>
                      <input
                        type="text"
                        id="resetToken"
                        name="resetToken"
                        autoComplete="off"
                        value={resetToken}
                        onChange={(e) => setResetToken(e.target.value)}
                        className={INPUT_CLASS}
                        placeholder="Paste reset token received"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-0.5">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 ml-1">
                      New Password
                    </label>
                    <div className="relative group">
                      <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none z-10">
                        <FiLock className="text-slate-400 dark:text-slate-500 group-focus-within:text-blue-600 dark:group-focus-within:text-blue-400 transition-colors text-sm" />
                      </div>
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        id="newPassword"
                        name="auth_new_secret"
                        autoComplete="new-password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        onFocus={() => setInputsUnlocked(true)}
                        readOnly={!inputsUnlocked}
                        className="w-full pl-9 pr-9 py-2 rounded-xl focus:outline-none focus:ring-2 backdrop-blur-md transform-gpu transition-all duration-300 text-xs sm:text-sm bg-white dark:bg-black/20 border border-slate-200/90 dark:border-white/10 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:ring-blue-500/30 dark:focus:ring-blue-600/50 focus:border-blue-500 focus:bg-white dark:focus:bg-black/40 shadow-xs dark:shadow-inner"
                        placeholder="Enter new password"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
                        title={showNewPassword ? 'Hide password' : 'Show password'}
                      >
                        {showNewPassword ? <FiEyeOff className="text-sm" /> : <FiEye className="text-sm" />}
                      </button>
                    </div>
                  </div>
                </>
              )}

              {/* Registration Role & Approval Notice */}
              {/* {isRegisterMode && (
                <p className="text-[10px] font-medium text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
                  Self-registration assigns the <span className="font-mono font-bold">SALES_EXECUTIVE</span> role and remains inactive until approved by an Admin.
                </p>
              )} */}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full mt-2 sm:mt-2.5 py-2.5 flex items-center justify-center text-white rounded-xl transition-all duration-300 font-semibold group disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 shadow-md shadow-blue-600/25 hover:shadow-blue-600/40 text-xs sm:text-sm active:scale-[0.99]"
              >
                {isLoading ? (
                  <FiLoader className="animate-spin text-base" />
                ) : (
                  <>
                    {authMode === 'register'
                      ? 'Submit Registration'
                      : authMode === 'forgot'
                        ? 'Send Reset Instructions'
                        : authMode === 'reset'
                          ? 'Reset Password'
                          : loginMethod === 'otp'
                            ? loginOtpSent
                              ? 'Verify OTP & Sign In'
                              : 'Send Login OTP'
                            : 'LogIn'}
                    <FiArrowRight className="ml-2 group-hover:translate-x-1 transition-transform text-sm" />
                  </>
                )}
              </button>
            </form>

            {/* Bottom Switch Link */}
            <div className="mt-2.5 sm:mt-3 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
              {authMode === 'register' ? (
                <span>
                  Already registered?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Sign In
                  </button>
                </span>
              ) : authMode === 'forgot' ? (
                <span>
                  Remembered your password?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Sign In
                  </button>
                </span>
              ) : authMode === 'reset' ? (
                <span>
                  Need another token?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Request Again
                  </button>
                </span>
              ) : (
                <span>
                  Need an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className="font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Self Register
                  </button>
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
