import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { jwtDecode } from 'jwt-decode';
import {
  api,
  refreshAuthToken,
  sendLoginOtpApi,
  verifyLoginOtpApi,
  sendRegisterOtpApi,
  verifyRegisterOtpApi,
  getPermissionsCatalogApi
} from '../api/axios';
import { DEFAULT_ROLE_PERMISSIONS, checkPermission } from '../utils/rbac';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [userPermissions, setUserPermissions] = useState([]);
  const [permissionsLoaded, setPermissionsLoaded] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const initAuth = async () => {
      const token = sessionStorage.getItem('accessToken');
      const refreshToken = sessionStorage.getItem('refreshToken');

      if (token) {
        try {
          const decoded = jwtDecode(token);
          if (decoded.exp * 1000 < Date.now()) {
            if (refreshToken) {
              try {
                const { accessToken } = await refreshAuthToken();
                const savedUser = sessionStorage.getItem('user');
                if (savedUser) {
                  setUser({ ...JSON.parse(savedUser), token: accessToken });
                }
              } catch {
                logout();
              }
            } else {
              logout();
            }
          } else {
            const savedUser = sessionStorage.getItem('user');
            if (savedUser) {
              setUser({ ...JSON.parse(savedUser), token });
            } else {
              const role = (decoded.role || 'ADMIN').toLowerCase();
              const name = `${decoded.firstName || ''} ${decoded.lastName || ''}`.trim() || decoded.email;
              setUser({ id: decoded.id, _id: decoded.id, role, name, email: decoded.email, token });
            }

            // Silently sync latest profile in background to keep avatar/name current
            const decodedRole = (decoded.role || 'ADMIN').toLowerCase();
            const profileEndpoint = decodedRole === 'admin' ? '/v1/admin/profile' : '/v1/auth/me';
            api.get(profileEndpoint)
              .then((res) => {
                const profileData = res.data?.data || res.data?.user || res.data;
                if (profileData && typeof profileData === 'object') {
                  const newAvatar = profileData.profileImage || profileData.avatar;
                  const newName =
                    profileData.fullName ||
                    `${profileData.firstName || ''} ${profileData.lastName || ''}`.trim();

                  setUser((prev) => {
                    const merged = {
                      ...(prev || {}),
                      ...profileData,
                      role: (profileData.role || prev?.role || '').toLowerCase(),
                      rawRole: profileData.role || prev?.rawRole,
                      permissions: Array.isArray(profileData.permissions)
                        ? profileData.permissions
                        : prev?.permissions,
                      avatar: newAvatar || prev?.avatar,
                      profileImage: newAvatar || prev?.profileImage,
                      name: newName || prev?.name
                    };
                    sessionStorage.setItem('user', JSON.stringify(merged));
                    return merged;
                  });
                }
              })
              .catch(() => {});
          }
        } catch {
          logout();
        }
      }
      setLoading(false);
    };

    initAuth();
  }, []);

  // Auto-sync user profile & permissions when returning to the tab (throttled)
  useEffect(() => {
    if (!user?.token && !sessionStorage.getItem('accessToken')) return;
    let lastSync = 0;

    const syncProfile = () => {
      const token = sessionStorage.getItem('accessToken');
      if (!token) return;
      const now = Date.now();
      if (now - lastSync < 15000) return;
      lastSync = now;

      const userRole = String(user?.role || '').toLowerCase();
      const profileEndpoint = userRole === 'admin' ? '/v1/admin/profile' : '/v1/auth/me';
      api
        .get(profileEndpoint)
        .then((res) => {
          const profileData = res.data?.data || res.data?.user || res.data;
          if (!profileData || typeof profileData !== 'object') return;
          setUser((prev) => {
            if (!prev) return prev;
            const nextRole = (profileData.role || prev.role || '').toLowerCase();
            const nextPerms = Array.isArray(profileData.permissions)
              ? profileData.permissions
              : prev.permissions;
            const permsChanged =
              JSON.stringify(nextPerms || []) !== JSON.stringify(prev.permissions || []);
            const roleChanged = nextRole !== prev.role;
            if (!permsChanged && !roleChanged) return prev;
            const merged = {
              ...prev,
              ...profileData,
              role: nextRole,
              rawRole: profileData.role || prev.rawRole,
              permissions: nextPerms
            };
            sessionStorage.setItem('user', JSON.stringify(merged));
            return merged;
          });
        })
        .catch(() => {});
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') syncProfile();
    };

    window.addEventListener('focus', syncProfile);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', syncProfile);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [user?.role, user?.token]);

  useEffect(() => {
    let isMounted = true;
    const loadPermissions = async () => {
      if (!user) {
        setUserPermissions([]);
        setPermissionsLoaded(false);
        return;
      }
      const userRole = (user.role || '').toLowerCase();
      if (userRole === 'admin') {
        setUserPermissions(
          Array.isArray(user.permissions) && user.permissions.length > 0
            ? user.permissions
            : DEFAULT_ROLE_PERMISSIONS.admin
        );
        setPermissionsLoaded(true);
        return;
      }

      if (Array.isArray(user.permissions)) {
        setUserPermissions(user.permissions);
        setPermissionsLoaded(true);
        return;
      }

      try {
        const res = await getPermissionsCatalogApi();
        if (!isMounted) return;
        const roleDefaults = res?.data?.data?.roleDefaults || res?.data?.roleDefaults || {};
        const upperRole = userRole.toUpperCase();
        if (Array.isArray(roleDefaults[upperRole])) {
          setUserPermissions(roleDefaults[upperRole]);
        } else {
          setUserPermissions(DEFAULT_ROLE_PERMISSIONS[userRole] || []);
        }
      } catch {
        if (!isMounted) return;
        setUserPermissions(DEFAULT_ROLE_PERMISSIONS[userRole] || []);
      } finally {
        if (isMounted) setPermissionsLoaded(true);
      }
    };

    loadPermissions();
    return () => {
      isMounted = false;
    };
  }, [user]);

  const hasPermission = useCallback(
    (permissionOrList) => checkPermission(permissionOrList, userPermissions, user?.role),
    [userPermissions, user?.role]
  );

  const persistAuthSession = (resData = {}, fallbackRole = 'ADMIN') => {
    const payload = resData.data || resData;
    const userObj = payload.user || payload;
    const tokens = payload.tokens || {};
    const token = tokens.accessToken || resData.token || payload.token;
    const refreshToken = tokens.refreshToken || resData.refreshToken || payload.refreshToken;

    if (token) {
      sessionStorage.setItem('accessToken', token);
    }
    if (refreshToken) {
      sessionStorage.setItem('refreshToken', refreshToken);
    }

    const role = (userObj.role || fallbackRole).toLowerCase();
    const name = userObj.name || `${userObj.firstName || ''} ${userObj.lastName || ''}`.trim() || userObj.email;

    const userData = {
      ...userObj,
      _id: userObj._id || userObj.id,
      role,
      rawRole: userObj.role,
      name,
      email: userObj.email,
      token
    };

    sessionStorage.setItem('user', JSON.stringify(userData));
    setUser(userData);
    return resData;
  };

  const login = async (email, password) => {
    const response = await api.post('/v1/auth/login', { email, password });
    return persistAuthSession(response.data || {}, 'ADMIN');
  };

  const sendLoginOtp = async (email) => {
    const response = await sendLoginOtpApi(email);
    return response.data;
  };

  const verifyLoginOtp = async (email, otp) => {
    const response = await verifyLoginOtpApi({ email, otp });
    return persistAuthSession(response.data || {}, 'SALES_EXECUTIVE');
  };

  const sendRegisterOtp = async ({ email, firstName }) => {
    const response = await sendRegisterOtpApi({ email, firstName });
    return response.data;
  };

  const verifyRegisterOtp = async ({ email, otp }) => {
    const response = await verifyRegisterOtpApi({ email, otp });
    return response.data;
  };

  const register = async (registrationData) => {
    const response = await api.post('/v1/auth/register', registrationData);
    const resData = response.data || {};
    const payload = resData.data || resData;
    const tokens = payload.tokens || {};
    const hasAccessToken = Boolean(tokens.accessToken || resData.token || payload.token);
    if (hasAccessToken) {
      return persistAuthSession(resData, 'SALES_EXECUTIVE');
    }
    return resData;
  };

  const logout = async () => {
    const refreshToken = sessionStorage.getItem('refreshToken');
    try {
      if (refreshToken) {
        await api.post('/v1/auth/logout', { refreshToken });
      }
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      sessionStorage.removeItem('accessToken');
      sessionStorage.removeItem('refreshToken');
      sessionStorage.removeItem('user');
      setUser(null);
      setUserPermissions([]);
    }
  };

  const forgotPassword = async (email) => {
    try {
      const response = await api.post('/v1/auth/forgot-password', { email });
      return response.data;
    } catch (err) {
      throw err;
    }
  };

  const resetPassword = async ({ email, resetToken, newPassword }) => {
    try {
      const response = await api.post('/v1/auth/reset-password', {
        email,
        resetToken,
        newPassword
      });
      return response.data;
    } catch (err) {
      throw err;
    }
  };

  const updateUser = (updatedData) => {
    setUser((prev) => {
      const merged = { ...(prev || {}), ...updatedData };
      sessionStorage.setItem('user', JSON.stringify(merged));
      return merged;
    });
  };

  return (
    <AuthContext.Provider value={{
      user,
      setUser,
      updateUser,
      login,
      sendLoginOtp,
      verifyLoginOtp,
      sendRegisterOtp,
      verifyRegisterOtp,
      logout,
      register,
      forgotPassword,
      resetPassword,
      refreshAuthToken,
      loading,
      userPermissions,
      permissionsLoaded,
      hasPermission
    }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
