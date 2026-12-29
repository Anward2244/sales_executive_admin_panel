import axios from 'axios';

export const BASE_URL = import.meta.env.DEV
  ? ''
  : (import.meta.env.VITE_API_URL || import.meta.env.VITE_BACKEND_URL || 'http://213.210.36.19:5001');
// export const BASE_URL_DEV = 'http://192.168.1.4:5046';


const api = axios.create({
  baseURL: `${BASE_URL}/api`
});

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('accessToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

export const refreshAuthToken = async () => {
  const refreshToken = sessionStorage.getItem('refreshToken');
  if (!refreshToken) {
    throw new Error('No refresh token available');
  }

  const response = await axios.post(`${BASE_URL}/api/v1/auth/refresh`, {
    refreshToken
  });

  const resData = response.data || {};
  const data = resData.data || resData;
  const tokens = data.tokens || data;
  const newAccessToken = tokens.accessToken || data.accessToken || resData.accessToken;
  const newRefreshToken = tokens.refreshToken || data.refreshToken || resData.refreshToken;

  if (newAccessToken) {
    sessionStorage.setItem('accessToken', newAccessToken);
  }
  if (newRefreshToken) {
    sessionStorage.setItem('refreshToken', newRefreshToken);
  }

  return { accessToken: newAccessToken, refreshToken: newRefreshToken };
};

export const logoutApi = async (refreshToken) => {
  const token = refreshToken || sessionStorage.getItem('refreshToken');
  if (!token) return;
  return api.post('/v1/auth/logout', { refreshToken: token });
};

export const registerApi = async (data) => {
  return api.post('/v1/auth/register', data);
};

export const forgotPasswordApi = async (data) => {
  return api.post('/v1/auth/forgot-password', data);
};

export const resetPasswordApi = async (data) => {
  return api.post('/v1/auth/reset-password', data);
};

export const sendLoginOtpApi = async (email) => {
  try {
    return await api.post('/v1/auth/login/send-otp', { email });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/auth/login/send-otp', { email });
    }
    throw err;
  }
};

export const verifyLoginOtpApi = async ({ email, otp }) => {
  try {
    return await api.post('/v1/auth/login/verify-otp', { email, otp });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/auth/login/verify-otp', { email, otp });
    }
    throw err;
  }
};

export const sendRegisterOtpApi = async ({ email, firstName }) => {
  try {
    return await api.post('/v1/auth/register/send-otp', { email, firstName });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/auth/register/send-otp', { email, firstName });
    }
    throw err;
  }
};

export const verifyRegisterOtpApi = async ({ email, otp }) => {
  try {
    return await api.post('/v1/auth/register/verify-otp', { email, otp });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/auth/register/verify-otp', { email, otp });
    }
    throw err;
  }
};

export const getProfileApi = async () => {
  try {
    return await api.get('/v1/admin/profile');
  } catch (err) {
    if (err.response?.status === 404) {
      try {
        return await api.get('/admin/profile');
      } catch (innerErr) {
        if (innerErr.response?.status === 404) {
          return await api.get('/v1/auth/me');
        }
        throw innerErr;
      }
    }
    throw err;
  }
};

export const getAdminProfileApi = getProfileApi;

export const getAdminProfileActivityApi = async () => {
  try {
    return await api.get('/v1/admin/profile/activity');
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/admin/profile/activity');
    }
    throw err;
  }
};

export const patchAdminProfileApi = async (data) => {
  try {
    return await api.patch('/v1/admin/profile', data);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch('/admin/profile', data);
    }
    throw err;
  }
};

export const putAdminProfileApi = async (data) => {
  try {
    return await api.put('/v1/admin/profile', data);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.put('/admin/profile', data);
    }
    throw err;
  }
};

export const changeAdminPasswordApi = async (data) => {
  try {
    return await api.post('/v1/admin/profile/change-password', data);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/admin/profile/change-password', data);
    }
    throw err;
  }
};

export const uploadAdminAvatarApi = async (file) => {
  const formData = new FormData();
  formData.append('file', file);

  try {
    return await api.post('/v1/admin/profile/avatar', formData);
  } catch (err) {
    if (err.response?.status === 404) {
      try {
        return await api.post('/admin/profile/avatar', formData);
      } catch (inner404) {
        throw err;
      }
    }
    // If server expected 'avatar' instead of 'file'
    if (
      err.response?.data?.message?.toLowerCase().includes('unexpected file field') ||
      err.response?.status === 500
    ) {
      const altForm = new FormData();
      altForm.append('avatar', file);
      try {
        return await api.post('/v1/admin/profile/avatar', altForm);
      } catch (innerErr) {
        throw err;
      }
    }
    throw err;
  }
};

export const updateProfileApi = async (data) => {
  try {
    return await patchAdminProfileApi(data);
  } catch (err) {
    if (err.response?.status === 404 || err.response?.status === 405) {
      try {
        return await putAdminProfileApi(data);
      } catch (putErr) {
        if (putErr.response?.status === 404) {
          return await api.patch('/v1/auth/me', data);
        }
        throw putErr;
      }
    }
    throw err;
  }
};

export const updateAdminProfileApi = updateProfileApi;

export const getDashboardMetricsApi = async () => {
  try {
    return await api.get('/v1/dashboard');
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/dashboard');
    }
    throw err;
  }
};

export const getReportsApi = async (params = {}) => {
  try {
    return await api.get('/v1/reports', { params });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/reports', { params });
    }
    throw err;
  }
};

export const getTeamActivityReportApi = async (params = {}) => {
  try {
    return await api.get('/v1/reports/team-activity', { params });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/reports/team-activity', { params });
    }
    throw err;
  }
};

// Generic helper to fetch all paginated table data across pages
const fetchAllPages = async (primaryEndpoint, fallbackEndpoint, params = {}) => {
  const requestParams = { limit: 1000, ...params };
  let initialRes;
  let activeEndpoint = primaryEndpoint;

  try {
    initialRes = await api.get(activeEndpoint, { params: requestParams });
  } catch (err) {
    if (fallbackEndpoint && err.response?.status === 404) {
      activeEndpoint = fallbackEndpoint;
      initialRes = await api.get(activeEndpoint, { params: requestParams });
    } else {
      throw err;
    }
  }

  const resData = initialRes?.data;
  const firstPageItems = Array.isArray(resData?.data)
    ? resData.data
    : (Array.isArray(resData) ? resData : []);
  const meta = resData?.meta;

  // If backend returned paginated meta with multiple pages and caller did not restrict to a specific page
  if (meta && meta.totalPages > 1 && params.page === undefined) {
    try {
      const pagePromises = [];
      for (let p = 2; p <= meta.totalPages; p++) {
        pagePromises.push(
          api.get(activeEndpoint, { params: { ...requestParams, page: p } }).catch(() => null)
        );
      }
      const pageResponses = await Promise.all(pagePromises);
      const remainingItems = pageResponses
        .filter(Boolean)
        .flatMap((r) => (Array.isArray(r.data?.data) ? r.data.data : (Array.isArray(r.data) ? r.data : [])));

      const allItems = [...firstPageItems, ...remainingItems];

      return {
        ...initialRes,
        data: Array.isArray(resData)
          ? allItems
          : {
              ...resData,
              data: allItems,
              meta: {
                total: allItems.length,
                page: 1,
                limit: allItems.length,
                totalPages: 1,
                hasNextPage: false,
                hasPrevPage: false
              }
            }
      };
    } catch (e) {
      console.warn(`Failed to fetch all pages for ${activeEndpoint}:`, e);
    }
  }

  return initialRes;
};

export const getCompaniesApi = async (params = {}) => {
  return fetchAllPages('/v1/companies', '/companies', params);
};

export const getCompanyCodesApi = async () => {
  try {
    return await api.get('/v1/companies/codes');
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/companies/codes');
    }
    throw err;
  }
};

export const createCompanyApi = async (companyData) => {
  try {
    return await api.post('/companies', companyData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/v1/companies', companyData);
    }
    throw err;
  }
};

export const getCompanyByIdApi = async (id) => {
  try {
    return await api.get(`/v1/companies/${id}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get(`/companies/${id}`);
    }
    throw err;
  }
};

export const updateCompanyApi = async (id, companyData) => {
  try {
    return await api.patch(`/v1/companies/${id}`, companyData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch(`/companies/${id}`, companyData);
    }
    throw err;
  }
};

export const deleteCompanyApi = async (id) => {
  try {
    return await api.delete(`/companies/${id}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.delete(`/v1/companies/${id}`);
    }
    throw err;
  }
};

export const getDeletedCompaniesApi = async (params = {}) => {
  return fetchAllPages('/v1/companies/deleted', '/companies/deleted', params);
};

export const bulkDeleteCompaniesApi = async (ids = [], reason = '') => {
  const payload = { ids, ...(reason ? { reason } : {}) };
  try {
    return await api.post('/v1/companies/bulk-delete', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/companies/bulk-delete', payload);
    }
    throw err;
  }
};

export const bulkPermanentDeleteCompaniesApi = async (ids = []) => {
  const payload = { ids };
  try {
    return await api.post('/v1/companies/deleted/bulk-permanent', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/companies/deleted/bulk-permanent', payload);
    }
    throw err;
  }
};

export const restoreCompanyApi = async (id, reason = '') => {
  const enc = encodeURIComponent(id);
  const payload = reason ? { reason } : {};
  try {
    return await api.post(`/v1/companies/${enc}/restore`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post(`/companies/${enc}/restore`, payload);
    }
    throw err;
  }
};

export const permanentDeleteCompanyApi = async (id) => {
  const enc = encodeURIComponent(id);
  try {
    return await api.delete(`/v1/companies/${enc}/permanent`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.delete(`/companies/${enc}/permanent`);
    }
    throw err;
  }
};


export const getFirmsApi = async (params = {}) => {
  return fetchAllPages('/v1/firms', '/firms', params);
};

export const getFirmByIdApi = async (id) => {
  try {
    return await api.get(`/v1/firms/${id}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get(`/firms/${id}`);
    }
    throw err;
  }
};

export const createFirmApi = async (firmData) => {
  try {
    return await api.post('/v1/firms', firmData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/firms', firmData);
    }
    throw err;
  }
};

export const updateFirmApi = async (id, firmData) => {
  try {
    return await api.patch(`/v1/firms/${id}`, firmData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch(`/firms/${id}`, firmData);
    }
    throw err;
  }
};

export const deleteFirmApi = async (id) => {
  try {
    return await api.delete(`/v1/firms/${id}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.delete(`/firms/${id}`);
    }
    throw err;
  }
};

export const getDeletedFirmsApi = async (params = {}) => {
  return fetchAllPages('/v1/firms/deleted', '/firms/deleted', params);
};

export const bulkDeleteFirmsApi = async (ids = [], reason = '') => {
  const payload = { ids, ...(reason ? { reason } : {}) };
  try {
    return await api.post('/v1/firms/bulk-delete', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/firms/bulk-delete', payload);
    }
    throw err;
  }
};

export const bulkPermanentDeleteFirmsApi = async (ids = []) => {
  const payload = { ids };
  try {
    return await api.post('/v1/firms/deleted/bulk-permanent', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/firms/deleted/bulk-permanent', payload);
    }
    throw err;
  }
};

export const restoreFirmApi = async (id, reason = '') => {
  const enc = encodeURIComponent(id);
  const payload = reason ? { reason } : {};
  try {
    return await api.post(`/v1/firms/${enc}/restore`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post(`/firms/${enc}/restore`, payload);
    }
    throw err;
  }
};

export const permanentDeleteFirmApi = async (id) => {
  const enc = encodeURIComponent(id);
  try {
    return await api.delete(`/v1/firms/${enc}/permanent`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.delete(`/firms/${enc}/permanent`);
    }
    throw err;
  }
};

export const getFirmOnboardingRequestsApi = async (params = {}) => {
  return fetchAllPages('/v1/firms/onboarding-requests', '/firms/onboarding-requests', params);
};
export const getOnboardingRequestsApi = getFirmOnboardingRequestsApi;

export const onboardFirmApi = async (firmData) => {
  try {
    return await api.post('/v1/firms/onboard', firmData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/firms/onboard', firmData);
    }
    throw err;
  }
};
export const createFirmOnboardApi = onboardFirmApi;
export const createFirmOnboardingApi = onboardFirmApi;

export const reviewFirmApi = async (id, reviewData) => {
  const payload = typeof reviewData === 'string'
    ? { approvalStatus: reviewData }
    : reviewData;

  try {
    return await api.patch(`/v1/firms/${id}/review`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch(`/firms/${id}/review`, payload);
    }
    throw err;
  }
};
export const reviewFirmOnboardingApi = reviewFirmApi;

export const approveFirmOnboardingApi = async (id, extraData = {}) => {
  return reviewFirmApi(id, { approvalStatus: 'APPROVED', ...extraData });
};

export const rejectFirmOnboardingApi = async (id, rejectionReason = '') => {
  return reviewFirmApi(id, { approvalStatus: 'REJECTED', rejectionReason });
};

// Admin Onboarding & Creator APIs
export const adminOnboardFirmApi = async (firmData) => {
  try {
    return await api.post('/v1/firms/admin/onboard', firmData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/firms/admin/onboard', firmData);
    }
    throw err;
  }
};

export const getFirmOnboardingStatsApi = async () => {
  try {
    return await api.get('/v1/firms/admin/onboarding-stats');
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/firms/admin/onboarding-stats');
    }
    throw err;
  }
};

export const getFirmCreatorsApi = async (params = {}) => {
  try {
    return await api.get('/v1/firms/admin/creators', { params });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/firms/admin/creators', { params });
    }
    throw err;
  }
};

export const getFirmsByCreatorApi = async (salesExecutiveId, params = {}) => {
  try {
    return await api.get(`/v1/firms/admin/creators/${salesExecutiveId}`, { params });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get(`/firms/admin/creators/${salesExecutiveId}`, { params });
    }
    throw err;
  }
};

export const getFirmBulkTemplateApi = async () => {
  try {
    return await api.get('/v1/firms/admin/bulk-template', { responseType: 'blob' });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/firms/admin/bulk-template', { responseType: 'blob' });
    }
    throw err;
  }
};

export const bulkUploadFirmsApi = async (payload) => {
  try {
    return await api.post('/v1/firms/admin/bulk-upload', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/firms/admin/bulk-upload', payload);
    }
    throw err;
  }
};

export const bulkUploadFirmsFileApi = async (file, options = {}) => {
  const formData = new FormData();
  formData.append('file', file);
  if (options.companyId) formData.append('companyId', options.companyId);
  if (options.defaultApprovalStatus) formData.append('defaultApprovalStatus', options.defaultApprovalStatus);
  if (options.updateExisting !== undefined) formData.append('updateExisting', String(Boolean(options.updateExisting)));

  try {
    return await api.post('/v1/firms/admin/bulk-upload-file', formData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/firms/admin/bulk-upload-file', formData);
    }
    throw err;
  }
};

export const bulkReviewFirmsApi = async (payload) => {
  try {
    return await api.patch('/v1/firms/admin/bulk-review', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch('/firms/admin/bulk-review', payload);
    }
    throw err;
  }
};



const cleanStringArray = (value) =>
  Array.isArray(value)
    ? value.map((item) => (typeof item === 'object' && item !== null ? (item._id || item.id || '') : String(item ?? '')).trim()).filter(Boolean)
    : undefined;

const sanitizeUserPayload = (userData = {}, { isUpdate = false } = {}) => {
  const payload = {};
  const setIfDefined = (key, val) => {
    if (val !== undefined) payload[key] = val;
  };

  setIfDefined('name', typeof userData.name === 'string' ? userData.name.trim() : userData.name);
  setIfDefined('fullName', typeof userData.fullName === 'string' ? userData.fullName.trim() : userData.fullName);
  setIfDefined('firstName', typeof userData.firstName === 'string' ? userData.firstName.trim() : userData.firstName);
  setIfDefined('lastName', typeof userData.lastName === 'string' ? userData.lastName.trim() : userData.lastName);

  if (payload.firstName !== undefined || payload.lastName !== undefined) {
    const derivedFullName = [payload.firstName, payload.lastName].filter(Boolean).join(' ').trim();
    if (derivedFullName && !isUpdate) {
      if (payload.name === undefined) payload.name = derivedFullName;
      if (payload.fullName === undefined) payload.fullName = derivedFullName;
    }
  }

  setIfDefined('email', typeof userData.email === 'string' ? userData.email.trim() : userData.email);
  setIfDefined('password', userData.password);
  if (isUpdate) {
    setIfDefined('invalidateSessions', userData.invalidateSessions !== undefined ? Boolean(userData.invalidateSessions) : undefined);
  }
  setIfDefined('phone', typeof userData.phone === 'string' ? userData.phone.trim() : userData.phone);
  setIfDefined('role', userData.role);
  if (userData.permissions !== undefined) {
    setIfDefined('permissions', cleanStringArray(userData.permissions));
  }
  setIfDefined('assignedBillingUserId', userData.assignedBillingUserId);
  if (userData.assignedBillingUserIds !== undefined) {
    setIfDefined('assignedBillingUserIds', cleanStringArray(userData.assignedBillingUserIds));
  }
  setIfDefined('assignedBillingRole', userData.assignedBillingRole);
  if (userData.assignedSalesExecutiveIds !== undefined) {
    setIfDefined('assignedSalesExecutiveIds', cleanStringArray(userData.assignedSalesExecutiveIds));
  }
  setIfDefined('poVisibilityScope', userData.poVisibilityScope);
  if (isUpdate) {
    setIfDefined('profileImage', typeof userData.profileImage === 'string' ? userData.profileImage.trim() : userData.profileImage);
  }
  setIfDefined('isActive', userData.isActive !== undefined ? Boolean(userData.isActive) : undefined);

  // Preserve any additional supported fields passed by existing callers
  ['employeeCode', 'reportingManager', 'territory', 'emergencyContact', 'assignedCompanyIds'].forEach((key) => {
    setIfDefined(key, userData[key]);
  });

  return payload;
};

export const getUsersApi = async (params = {}) => {
  return fetchAllPages('/v1/users', '/users', params);
};

export const getUserByIdApi = async (id) => {
  const enc = encodeURIComponent(id);
  try {
    return await api.get(`/v1/users/${enc}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get(`/users/${enc}`);
    }
    throw err;
  }
};

export const getUserActivityApi = async (id, params = {}) => {
  const enc = encodeURIComponent(id);
  try {
    return await api.get(`/v1/users/${enc}/activity`, { params });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get(`/users/${enc}/activity`, { params });
    }
    throw err;
  }
};

export const createUserApi = async (userData) => {
  const payload = sanitizeUserPayload(userData, { isUpdate: false });
  try {
    return await api.post('/v1/users', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/users', payload);
    }
    throw err;
  }
};

export const updateUserApi = async (id, userData) => {
  const enc = encodeURIComponent(id);
  const payload = sanitizeUserPayload(userData, { isUpdate: true });
  try {
    return await api.patch(`/v1/users/${enc}`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch(`/users/${enc}`, payload);
    }
    throw err;
  }
};

export const deleteUserApi = async (id) => {
  const enc = encodeURIComponent(id);
  try {
    return await api.delete(`/v1/users/${enc}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.delete(`/users/${enc}`);
    }
    throw err;
  }
};

export const getDeletedUsersApi = async (params = {}) => {
  return fetchAllPages('/v1/users/deleted', '/users/deleted', params);
};

export const bulkDeleteUsersApi = async (ids = [], reason = '') => {
  const payload = { ids, ...(reason ? { reason } : {}) };
  try {
    return await api.post('/v1/users/bulk-delete', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/users/bulk-delete', payload);
    }
    throw err;
  }
};

export const bulkPermanentDeleteUsersApi = async (ids = []) => {
  const payload = { ids };
  try {
    return await api.post('/v1/users/deleted/bulk-permanent', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/users/deleted/bulk-permanent', payload);
    }
    throw err;
  }
};

export const restoreUserApi = async (id, reason = '') => {
  const enc = encodeURIComponent(id);
  const payload = reason ? { reason } : {};
  try {
    return await api.post(`/v1/users/${enc}/restore`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post(`/users/${enc}/restore`, payload);
    }
    throw err;
  }
};

export const permanentDeleteUserApi = async (id) => {
  const enc = encodeURIComponent(id);
  try {
    return await api.delete(`/v1/users/${enc}/permanent`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.delete(`/users/${enc}/permanent`);
    }
    throw err;
  }
};

export const updateUserStatusApi = async (id, isActive) => {
  try {
    return await api.patch(`/v1/users/${id}/status`, { isActive });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch(`/users/${id}/status`, { isActive });
    }
    throw err;
  }
};

export const setUserPasswordApi = async (id, { password, newPassword, invalidateSessions = true }) => {
  const pwd = newPassword ?? password;
  const payload = {
    password: pwd,
    newPassword: pwd,
    invalidateSessions: Boolean(invalidateSessions)
  };
  try {
    return await api.patch(`/v1/users/${id}/password`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      try {
        return await api.patch(`/users/${id}/password`, payload);
      } catch (innerErr) {
        if (innerErr.response?.status === 404) {
          return await api.patch(`/admin/users/${id}/password`, payload);
        }
        throw innerErr;
      }
    }
    throw err;
  }
};

export const updateUserBillingAssignmentApi = async (id, payload = {}) => {
  try {
    return await api.patch(`/v1/users/${id}/billing-assignment`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      try {
        return await api.patch(`/users/${id}/billing-assignment`, payload);
      } catch (innerErr) {
        if (innerErr.response?.status === 404) {
          return await api.patch(`/admin/users/${id}/billing-assignment`, payload);
        }
        throw innerErr;
      }
    }
    if (err.response?.status === 405) {
      try {
        return await api.put(`/v1/users/${id}/billing-assignment`, payload);
      } catch (putErr) {
        if (putErr.response?.status === 404) {
          return await api.put(`/users/${id}/billing-assignment`, payload);
        }
        throw putErr;
      }
    }
    throw err;
  }
};

export const updateUserTeamAssignmentApi = async (id, payload = {}) => {
  const enc = encodeURIComponent(id);
  try {
    return await api.patch(`/v1/users/${enc}/team-assignment`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      try {
        return await api.patch(`/users/${enc}/team-assignment`, payload);
      } catch (innerErr) {
        if (innerErr.response?.status === 404) {
          return await api.patch(`/admin/users/${enc}/team-assignment`, payload);
        }
        throw innerErr;
      }
    }
    if (err.response?.status === 405) {
      try {
        return await api.put(`/v1/users/${enc}/team-assignment`, payload);
      } catch (putErr) {
        if (putErr.response?.status === 404) {
          return await api.put(`/users/${enc}/team-assignment`, payload);
        }
        throw putErr;
      }
    }
    throw err;
  }
};

export const getPermissionsCatalogApi = async () => {
  try {
    return await api.get('/v1/users/permissions-catalog');
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/users/permissions-catalog');
    }
    throw err;
  }
};

export const updateUserPermissionsApi = async (id, permissions = []) => {
  const payload = { permissions };
  try {
    return await api.patch(`/v1/users/${id}/permissions`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch(`/users/${id}/permissions`, payload);
    }
    throw err;
  }
};

// Roles Management APIs
export const getRolesApi = async (params = {}) => {
  try {
    return await api.get('/v1/roles', { params });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/roles', { params });
    }
    throw err;
  }
};

export const getRoleByIdApi = async (id) => {
  try {
    return await api.get(`/v1/roles/${id}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get(`/roles/${id}`);
    }
    throw err;
  }
};

export const createRoleApi = async (roleData) => {
  try {
    return await api.post('/v1/roles', roleData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/roles', roleData);
    }
    throw err;
  }
};

export const updateRoleApi = async (id, roleData) => {
  try {
    return await api.patch(`/v1/roles/${id}`, roleData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch(`/roles/${id}`, roleData);
    }
    throw err;
  }
};

export const deleteRoleApi = async (id) => {
  try {
    return await api.delete(`/v1/roles/${id}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.delete(`/roles/${id}`);
    }
    throw err;
  }
};

export const upsertRoleCredentialsApi = async (id, payload) => {
  try {
    return await api.post(`/v1/roles/${id}/credentials`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post(`/roles/${id}/credentials`, payload);
    }
    throw err;
  }
};

export const updateRolePasswordApi = async (id, payload) => {
  try {
    return await api.patch(`/v1/roles/${id}/password`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch(`/roles/${id}/password`, payload);
    }
    throw err;
  }
};

export const forceLogoutUserApi = async (id, payload = {}) => {
  const body = {
    reason: payload.reason || 'Session reset by Administrator',
    clearPushTokens: payload.clearPushTokens !== undefined ? Boolean(payload.clearPushTokens) : true
  };
  try {
    return await api.post(`/v1/users/${id}/force-logout`, body);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post(`/users/${id}/force-logout`, body);
    }
    throw err;
  }
};

export const forceLogoutAllUsersApi = async (payload = {}) => {
  const body = {
    role: payload.role || 'ALL',
    reason: payload.reason || 'Mandatory security sign-out',
    clearPushTokens: payload.clearPushTokens !== undefined ? Boolean(payload.clearPushTokens) : true
  };
  try {
    return await api.post('/v1/users/force-logout-all', body);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/users/force-logout-all', body);
    }
    throw err;
  }
};

export const getCategoryApi = async (params = {}) => {
  return fetchAllPages('/v1/categories', '/categories', params);
};

export const createCategoryApi = async (categoryData) => {
  try {
    return await api.post('/v1/categories', categoryData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/categories', categoryData);
    }
    throw err;
  }
};

export const getCategoryByIdApi = async (id) => {
  try {
    return await api.get(`/v1/categories/${id}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get(`/categories/${id}`);
    }
    throw err;
  }
};

export const updateCategoryApi = async (id, categoryData) => {
  try {
    return await api.patch(`/v1/categories/${id}`, categoryData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch(`/categories/${id}`, categoryData);
    }
    throw err;
  }
};

export const deleteCategoryApi = async (id) => {
  try {
    return await api.delete(`/v1/categories/${id}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.delete(`/categories/${id}`);
    }
    throw err;
  }
};

export const reorderCategoriesApi = async (reorderData) => {
  try {
    return await api.put('/v1/categories/reorder', reorderData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.put('/categories/reorder', reorderData);
    }
    throw err;
  }
};

export const patchReorderCategoriesApi = async (reorderData) => {
  try {
    return await api.patch('/v1/categories/reorder', reorderData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch('/categories/reorder', reorderData);
    }
    throw err;
  }
};

export const getBrandsApi = async (params = {}) => {
  return fetchAllPages('/v1/brands', '/brands', params);
};

export const createBrandApi = async (brandData) => {
  try {
    return await api.post('/v1/brands', brandData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/brands', brandData);
    }
    throw err;
  }
};

export const syncBrandsApi = async () => {
  try {
    return await api.post('/v1/brands/sync');
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/brands/sync');
    }
    throw err;
  }
};

export const reorderBrandsApi = async (reorderData) => {
  try {
    return await api.put('/v1/brands/reorder', reorderData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.put('/brands/reorder', reorderData);
    }
    throw err;
  }
};

export const patchReorderBrandsApi = async (reorderData) => {
  try {
    return await api.patch('/v1/brands/reorder', reorderData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch('/brands/reorder', reorderData);
    }
    throw err;
  }
};

export const getBrandByIdApi = async (id) => {
  try {
    return await api.get(`/v1/brands/${id}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get(`/brands/${id}`);
    }
    throw err;
  }
};

export const updateBrandApi = async (id, brandData) => {
  try {
    return await api.put(`/v1/brands/${id}`, brandData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.put(`/brands/${id}`, brandData);
    }
    throw err;
  }
};

export const patchBrandApi = async (id, brandData) => {
  try {
    return await api.patch(`/v1/brands/${id}`, brandData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch(`/brands/${id}`, brandData);
    }
    throw err;
  }
};

export const deleteBrandApi = async (id) => {
  try {
    return await api.delete(`/v1/brands/${id}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.delete(`/brands/${id}`);
    }
    throw err;
  }
};

export const getProductsApi = async (params = {}) => {
  return fetchAllPages('/v1/products', '/products', params);
};

export const createProductApi = async (productData) => {
  try {
    return await api.post('/products', productData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/v1/products', productData);
    }
    throw err;
  }
};

export const bulkCreateProductsApi = async (productsArray) => {
  try {
    return await api.post('/products', { products: productsArray });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/v1/products', { products: productsArray });
    }
    throw err;
  }
};

export const getProductByIdApi = async (id) => {
  try {
    return await api.get(`/v1/products/${id}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get(`/products/${id}`);
    }
    throw err;
  }
};

export const updateProductApi = async (id, productData) => {
  try {
    return await api.put(`/v1/products/${id}`, productData);
  } catch (err) {
    if (err.response?.status === 404 || err.response?.status === 405) {
      try {
        return await api.patch(`/v1/products/${id}`, productData);
      } catch (err2) {
        if (err2.response?.status === 404 || err2.response?.status === 405) {
          return await api.put(`/products/${id}`, productData);
        }
        throw err2;
      }
    }
    throw err;
  }
};

export const deleteProductApi = async (id) => {
  try {
    return await api.delete(`/v1/products/${id}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.delete(`/products/${id}`);
    }
    throw err;
  }
};

// Product Variants APIs
export const createProductVariantApi = async (productId, variantData) => {
  try {
    return await api.post(`/products/${productId}/variants`, variantData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post(`/v1/products/${productId}/variants`, variantData);
    }
    throw err;
  }
};

export const updateProductVariantApi = async (productId, variantId, variantData) => {
  try {
    return await api.put(`/products/${productId}/variants/${variantId}`, variantData);
  } catch (err) {
    if (err.response?.status === 404 || err.response?.status === 405) {
      try {
        return await api.patch(`/products/${productId}/variants/${variantId}`, variantData);
      } catch (err2) {
        if (err2.response?.status === 404 || err2.response?.status === 405) {
          return await api.put(`/v1/products/${productId}/variants/${variantId}`, variantData);
        }
        throw err2;
      }
    }
    throw err;
  }
};

export const deleteProductVariantApi = async (productId, variantId) => {
  try {
    return await api.delete(`/products/${productId}/variants/${variantId}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.delete(`/v1/products/${productId}/variants/${variantId}`);
    }
    throw err;
  }
};

// Product Availability Requests APIs
export const getProductRequestsApi = async (params = {}) => {
  try {
    return await api.get('/v1/product-requests', { params });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/product-requests', { params });
    }
    throw err;
  }
};

export const getMyProductRequestsApi = async (params = {}) => {
  try {
    return await api.get('/v1/product-requests/my', { params });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/product-requests/my', { params });
    }
    throw err;
  }
};

export const getProductRequestByIdApi = async (id) => {
  try {
    return await api.get(`/v1/product-requests/${id}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get(`/product-requests/${id}`);
    }
    throw err;
  }
};

export const createProductRequestApi = async (payload) => {
  try {
    return await api.post('/v1/product-requests', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/product-requests', payload);
    }
    throw err;
  }
};

export const sendProductRequestMessageApi = async (id, message) => {
  const payload = typeof message === 'string' ? { message } : message;
  try {
    return await api.post(`/v1/product-requests/${id}/messages`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post(`/product-requests/${id}/messages`, payload);
    }
    throw err;
  }
};

export const updateProductRequestStatusApi = async (id, payload) => {
  try {
    return await api.patch(`/v1/product-requests/${id}/status`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch(`/product-requests/${id}/status`, payload);
    }
    throw err;
  }
};

// Purchase Orders APIs
export const getPurchaseOrdersApi = async (params = {}) => {
  return fetchAllPages('/v1/purchase-orders', '/purchase-orders', params);
};

export const getBillingQueueApi = async (params = {}) => {
  return fetchAllPages('/v1/purchase-orders/billing/queue', '/purchase-orders/billing/queue', params);
};

export const createPurchaseOrderApi = async (orderData) => {
  try {
    return await api.post('/v1/purchase-orders', orderData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/purchase-orders', orderData);
    }
    throw err;
  }
};

export const getPurchaseOrderByIdApi = async (id) => {
  try {
    return await api.get(`/v1/purchase-orders/${id}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get(`/purchase-orders/${id}`);
    }
    throw err;
  }
};

export const getPurchaseOrderPdfApi = async (id) => {
  try {
    return await api.get(`/v1/purchase-orders/${id}/pdf`, { responseType: 'blob' });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get(`/purchase-orders/${id}/pdf`, { responseType: 'blob' });
    }
    throw err;
  }
};

export const approvePurchaseOrderApi = async (id, data = {}) => {
  try {
    return await api.patch(`/v1/purchase-orders/${id}/approve`, data);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch(`/purchase-orders/${id}/approve`, data);
    }
    throw err;
  }
};

export const rejectPurchaseOrderApi = async (id, reasonData) => {
  const payload = typeof reasonData === 'string' ? { reason: reasonData } : reasonData;
  try {
    return await api.patch(`/v1/purchase-orders/${id}/reject`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch(`/purchase-orders/${id}/reject`, payload);
    }
    throw err;
  }
};

export const dispatchPurchaseOrderApi = async (id, data = {}) => {
  try {
    return await api.patch(`/v1/purchase-orders/${id}/dispatch`, data);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch(`/purchase-orders/${id}/dispatch`, data);
    }
    throw err;
  }
};

export const uploadPurchaseOrderInvoiceApi = async (id, data) => {
  try {
    return await api.post(`/v1/purchase-orders/${id}/invoice`, data);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post(`/purchase-orders/${id}/invoice`, data);
    }
    throw err;
  }
};

export const updatePurchaseOrderInvoiceApi = async (id, data) => {
  try {
    return await api.put(`/v1/purchase-orders/${id}/invoice`, data);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.put(`/purchase-orders/${id}/invoice`, data);
    }
    throw err;
  }
};

export const getPurchaseOrderInvoiceFileApi = async (id) => {
  try {
    return await api.get(`/v1/purchase-orders/${id}/invoice/file`, { responseType: 'blob' });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get(`/purchase-orders/${id}/invoice/file`, { responseType: 'blob' });
    }
    throw err;
  }
};

export const switchPurchaseOrderCompanyApi = async (id, payload) => {
  try {
    return await api.patch(`/v1/purchase-orders/${id}/company`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch(`/purchase-orders/${id}/company`, payload);
    }
    throw err;
  }
};

export const cancelPurchaseOrderApi = async (id, payload = {}) => {
  const body = typeof payload === 'string' ? { reason: payload } : payload;
  try {
    return await api.post(`/v1/purchase-orders/${id}/cancel`, body);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post(`/purchase-orders/${id}/cancel`, body);
    }
    throw err;
  }
};

export const deletePurchaseOrderApi = async (id) => {
  const enc = encodeURIComponent(id);
  try {
    return await api.delete(`/v1/purchase-orders/${enc}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.delete(`/purchase-orders/${enc}`);
    }
    throw err;
  }
};

export const getDeletedPurchaseOrdersApi = async (params = {}) => {
  return fetchAllPages('/v1/purchase-orders/deleted', '/purchase-orders/deleted', params);
};

export const bulkDeletePurchaseOrdersApi = async (ids = [], reason = '') => {
  const payload = { ids, ...(reason ? { reason } : {}) };
  try {
    return await api.post('/v1/purchase-orders/bulk-delete', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/purchase-orders/bulk-delete', payload);
    }
    throw err;
  }
};

export const bulkPermanentDeletePurchaseOrdersApi = async (ids = []) => {
  const payload = { ids };
  try {
    return await api.post('/v1/purchase-orders/deleted/bulk-permanent', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/purchase-orders/deleted/bulk-permanent', payload);
    }
    throw err;
  }
};

export const restorePurchaseOrderApi = async (id, reason = '') => {
  const enc = encodeURIComponent(id);
  const payload = reason ? { reason } : {};
  try {
    return await api.post(`/v1/purchase-orders/${enc}/restore`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post(`/purchase-orders/${enc}/restore`, payload);
    }
    throw err;
  }
};

export const permanentDeletePurchaseOrderApi = async (id) => {
  const enc = encodeURIComponent(id);
  try {
    return await api.delete(`/v1/purchase-orders/${enc}/permanent`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.delete(`/purchase-orders/${enc}/permanent`);
    }
    throw err;
  }
};

export const modifyPurchaseOrderApi = async (id, payload = {}) => {
  try {
    return await api.patch(`/v1/purchase-orders/${id}`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch(`/purchase-orders/${id}`, payload);
    }
    throw err;
  }
};

export const getPurchaseOrderBillingNotesApi = async (id) => {
  try {
    return await api.get(`/v1/purchase-orders/${id}/billing-notes`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get(`/purchase-orders/${id}/billing-notes`);
    }
    throw err;
  }
};

export const addPurchaseOrderBillingNoteApi = async (id, payload = {}) => {
  try {
    return await api.post(`/v1/purchase-orders/${id}/billing-note`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post(`/purchase-orders/${id}/billing-note`, payload);
    }
    if (err.response?.status === 405) {
      try {
        return await api.patch(`/v1/purchase-orders/${id}/billing-note`, payload);
      } catch (patchErr) {
        if (patchErr.response?.status === 404) {
          return await api.patch(`/purchase-orders/${id}/billing-note`, payload);
        }
        throw patchErr;
      }
    }
    throw err;
  }
};

export const assignPurchaseOrderBillingApi = async (id, payload = {}) => {
  try {
    return await api.patch(`/v1/purchase-orders/${id}/assign-billing`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch(`/purchase-orders/${id}/assign-billing`, payload);
    }
    throw err;
  }
};

// In-App Notification APIs
export const getNotificationsApi = async (params = {}) => {
  return fetchAllPages('/v1/notifications', '/notifications', params);
};

export const markNotificationAsReadApi = async (id) => {
  try {
    return await api.patch(`/v1/notifications/${id}/read`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch(`/notifications/${id}/read`);
    }
    throw err;
  }
};

export const markAllNotificationsAsReadApi = async () => {
  try {
    return await api.patch('/v1/notifications/read-all');
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch('/notifications/read-all');
    }
    throw err;
  }
};

export const registerDeviceTokenApi = async (tokenData) => {
  try {
    return await api.post('/v1/notifications/device-token', tokenData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/notifications/device-token', tokenData);
    }
    throw err;
  }
};

export const updateDeviceStatusApi = async (statusData) => {
  try {
    return await api.post('/v1/notifications/device-status', statusData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/notifications/device-status', statusData);
    }
    throw err;
  }
};

export const getAdminDevicesStatusApi = async (params = {}) => {
  try {
    return await api.get('/v1/notifications/admin/devices-status', { params });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/notifications/admin/devices-status', { params });
    }
    throw err;
  }
};

export const broadcastNotificationApi = async (payload) => {
  try {
    return await api.post('/v1/notifications/broadcast', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/notifications/broadcast', payload);
    }
    throw err;
  }
};

// Web Push Notification APIs
export const getWebPushConfigApi = async () => {
  try {
    return await api.get('/v1/notifications/web-push/config');
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/notifications/web-push/config');
    }
    throw err;
  }
};

export const getWebPushSubscriptionsApi = async () => {
  try {
    return await api.get('/v1/notifications/web-push/subscriptions');
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/notifications/web-push/subscriptions');
    }
    throw err;
  }
};

export const subscribeWebPushApi = async (payload) => {
  try {
    return await api.post('/v1/notifications/web-push/subscribe', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/notifications/web-push/subscribe', payload);
    }
    throw err;
  }
};

export const unsubscribeWebPushApi = async (payload = {}) => {
  try {
    return await api.post('/v1/notifications/web-push/unsubscribe', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/notifications/web-push/unsubscribe', payload);
    }
    throw err;
  }
};

export const testWebPushApi = async (payload = {}) => {
  const body = {
    title: payload.title || 'Whatnot Admin Web Push Active',
    message: payload.message || 'Browser alerts are connected for real-time PO updates.',
    url: payload.url || '/purchase-orders'
  };
  try {
    return await api.post('/v1/notifications/web-push/test', body);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/notifications/web-push/test', body);
    }
    throw err;
  }
};

// App Configuration & Maintenance APIs
export const getAppConfigApi = async () => {
  try {
    return await api.get('/v1/app-config');
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/app-config');
    }
    throw err;
  }
};

export const getAdminAppConfigApi = async () => {
  try {
    return await api.get('/v1/app-config/admin');
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/app-config/admin');
    }
    throw err;
  }
};

export const updateAdminAppConfigApi = async (payload) => {
  try {
    return await api.put('/v1/app-config/admin', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.put('/app-config/admin', payload);
    }
    throw err;
  }
};

// Email Notification & Delivery Logs APIs
export const getEmailLogsApi = async (params = {}) => {
  return fetchAllPages('/emails/logs', '/v1/emails/logs', params);
};

export const resendEmailApi = async (id, customRecipients = []) => {
  const payload =
    Array.isArray(customRecipients) && customRecipients.length > 0
      ? { customRecipients }
      : {};
  try {
    return await api.post(`/emails/resend/${id}`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post(`/v1/emails/resend/${id}`, payload);
    }
    throw err;
  }
};

export const getEmailRecipientsApi = async () => {
  try {
    return await api.get('/emails/recipients');
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/v1/emails/recipients');
    }
    throw err;
  }
};

export const updateEmailRecipientsApi = async (recipients = [], cc = []) => {
  const payload = { recipients, cc };
  try {
    return await api.put('/emails/recipients', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.put('/v1/emails/recipients', payload);
    }
    throw err;
  }
};

export const getEmailPreviewHtmlApi = async () => {
  try {
    return await api.get('/emails/preview/html', { responseType: 'text' });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/v1/emails/preview/html', { responseType: 'text' });
    }
    throw err;
  }
};

export const getEmailPreviewPdfApi = async () => {
  try {
    return await api.get('/emails/preview/pdf', { responseType: 'blob' });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/v1/emails/preview/pdf', { responseType: 'blob' });
    }
    throw err;
  }
};

export const sendTestEmailPreviewApi = async (data = {}) => {
  try {
    return await api.post('/emails/preview/test-send', data);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/v1/emails/preview/test-send', data);
    }
    throw err;
  }
};

// PO / Sales Order PDF Template APIs
export const getEmailTemplateApi = async () => {
  try {
    return await api.get('/emails/template');
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/v1/emails/template');
    }
    throw err;
  }
};

export const updateEmailTemplateApi = async (payload) => {
  try {
    return await api.put('/emails/template', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.put('/v1/emails/template', payload);
    }
    throw err;
  }
};

export const patchEmailTemplateApi = async (payload) => {
  try {
    return await api.patch('/emails/template', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch('/v1/emails/template', payload);
    }
    throw err;
  }
};

export const uploadEmailTemplateLogoApi = async ({ file, companyKey, assetType = 'logo' }) => {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('companyKey', companyKey);
  if (assetType) formData.append('assetType', assetType);
  try {
    return await api.post('/emails/template/logo', formData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/v1/emails/template/logo', formData);
    }
    throw err;
  }
};

export const resetEmailTemplateApi = async () => {
  try {
    return await api.post('/emails/template/reset');
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/v1/emails/template/reset');
    }
    throw err;
  }
};



// Brand Routing Matrix APIs
export const getBrandRoutingMatrixApi = async () => {
  try {
    return await api.get('/v1/brand-routings/matrix');
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/brand-routings/matrix');
    }
    throw err;
  }
};

export const getBrandRoutingByBrandApi = async (brand) => {
  const enc = encodeURIComponent(brand);
  try {
    return await api.get(`/v1/brand-routings/matrix/${enc}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get(`/brand-routings/matrix/${enc}`);
    }
    throw err;
  }
};

export const updateBrandRoutingMatrixApi = async (data) => {
  try {
    return await api.post('/v1/brand-routings/matrix', data);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/brand-routings/matrix', data);
    }
    throw err;
  }
};

export const bulkUpdateBrandRoutingMatrixApi = async (data) => {
  try {
    return await api.post('/v1/brand-routings/bulk-matrix', data);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/brand-routings/bulk-matrix', data);
    }
    throw err;
  }
};

export const resolveBrandRoutingApi = async (brand, state, city) => {
  const params = new URLSearchParams();
  if (brand) params.set('brand', brand);
  if (state) params.set('state', state);
  if (city) params.set('city', city);
  const qStr = params.toString();

  try {
    return await api.get(`/v1/brand-routings/resolve?${qStr}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get(`/brand-routings/resolve?${qStr}`);
    }
    throw err;
  }
};

export const deleteBrandRoutingApi = async (id) => {
  const enc = encodeURIComponent(id);
  try {
    return await api.delete(`/v1/brand-routings/${enc}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.delete(`/brand-routings/${enc}`);
    }
    throw err;
  }
};

export const seedDefaultBrandRoutingsApi = async () => {
  try {
    return await api.post('/v1/brand-routings/seed-defaults');
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/brand-routings/seed-defaults');
    }
    throw err;
  }
};

// Support Chat APIs
export const getMySupportChatApi = async () => {
  try {
    return await api.get('/v1/support-chat/my');
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/support-chat/my');
    }
    throw err;
  }
};

export const sendMySupportMessageApi = async (payload) => {
  try {
    return await api.post('/v1/support-chat/my/messages', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/support-chat/my/messages', payload);
    }
    throw err;
  }
};

export const getSupportConversationsApi = async (params = {}) => {
  try {
    return await api.get('/v1/support-chat', { params });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/support-chat', { params });
    }
    throw err;
  }
};

export const getSupportConversationMessagesApi = async (conversationId, params = {}) => {
  try {
    return await api.get(`/v1/support-chat/${conversationId}/messages`, { params });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get(`/support-chat/${conversationId}/messages`, { params });
    }
    throw err;
  }
};

export const sendSupportReplyApi = async (conversationId, payload) => {
  try {
    return await api.post(`/v1/support-chat/${conversationId}/messages`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post(`/support-chat/${conversationId}/messages`, payload);
    }
    throw err;
  }
};

export const updateSupportConversationStatusApi = async (conversationId, status) => {
  try {
    return await api.patch(`/v1/support-chat/${conversationId}/status`, { status });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch(`/support-chat/${conversationId}/status`, { status });
    }
    throw err;
  }
};

export const getMySupportUnreadApi = async () => {
  try {
    return await api.get('/v1/support-chat/my/unread');
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/support-chat/my/unread');
    }
    throw err;
  }
};

export const getSupportUnreadSummaryApi = async () => {
  try {
    return await api.get('/v1/support-chat/unread-summary');
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/support-chat/unread-summary');
    }
    throw err;
  }
};

export const sendSupportMessageToUserApi = async (userId, payload) => {
  const enc = encodeURIComponent(userId);
  try {
    return await api.post(`/v1/support-chat/user/${enc}/messages`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post(`/support-chat/user/${enc}/messages`, payload);
    }
    throw err;
  }
};

export const transferSupportConversationApi = async (conversationId, payload) => {
  const enc = encodeURIComponent(conversationId);
  try {
    return await api.post(`/v1/support-chat/${enc}/transfer`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post(`/support-chat/${enc}/transfer`, payload);
    }
    throw err;
  }
};

// Custom Fields APIs
export const getCustomFieldsApi = async (params = {}) => {
  try {
    return await api.get('/v1/custom-fields', { params });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/custom-fields', { params });
    }
    throw err;
  }
};

export const getCustomFieldsSchemaApi = async (entityType) => {
  const enc = encodeURIComponent(entityType);
  try {
    return await api.get(`/v1/custom-fields/schema/${enc}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get(`/custom-fields/schema/${enc}`);
    }
    throw err;
  }
};

export const createCustomFieldApi = async (payload) => {
  try {
    return await api.post('/v1/custom-fields', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/custom-fields', payload);
    }
    throw err;
  }
};

export const reorderCustomFieldsApi = async (entityType, orderedIds = []) => {
  const payload = { entityType, orderedIds };
  try {
    return await api.patch('/v1/custom-fields/reorder', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch('/custom-fields/reorder', payload);
    }
    throw err;
  }
};

export const updateCustomFieldApi = async (id, payload) => {
  try {
    return await api.patch(`/v1/custom-fields/${id}`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch(`/custom-fields/${id}`, payload);
    }
    throw err;
  }
};

export const deleteCustomFieldApi = async (id) => {
  try {
    return await api.delete(`/v1/custom-fields/${id}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.delete(`/custom-fields/${id}`);
    }
    throw err;
  }
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response && error.response.status === 401 && !originalRequest._retry) {
      // Don't loop if auth endpoints return 401
      const isAuthEndpoint =
        originalRequest.url?.includes('/auth/login') ||
        originalRequest.url?.includes('/auth/refresh') ||
        originalRequest.url?.includes('/auth/logout') ||
        originalRequest.url?.includes('/auth/register') ||
        originalRequest.url?.includes('/auth/forgot-password') ||
        originalRequest.url?.includes('/auth/reset-password');
      if (isAuthEndpoint) {
        return Promise.reject(error);
      }

      const storedRefreshToken = sessionStorage.getItem('refreshToken');
      if (!storedRefreshToken) {
        if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
          sessionStorage.removeItem('accessToken');
          sessionStorage.removeItem('refreshToken');
          sessionStorage.removeItem('user');
          window.location.href = '/login';
        }
        return Promise.reject(error);
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return api(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const { accessToken } = await refreshAuthToken();
        processQueue(null, accessToken);
        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        return api(originalRequest);
      } catch (refreshErr) {
        processQueue(refreshErr, null);
        if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
          sessionStorage.removeItem('accessToken');
          sessionStorage.removeItem('refreshToken');
          sessionStorage.removeItem('user');
          window.location.href = '/login';
        }
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

// Generic File Upload APIs (Documents / Images / Digital Stamps)
export const extractUploadedFileUrl = (response) => {
  const body = response?.data || {};
  const data = body.data ?? body;
  if (typeof data === 'string') return data;
  return data?.url || data?.path || data?.fileUrl || data?.location || body?.url || body?.path || '';
};

export const uploadSingleFileApi = async (file, folder = 'documents') => {
  const formData = new FormData();
  formData.append('file', file);
  if (folder) formData.append('folder', folder);
  try {
    return await api.post('/v1/upload/single', formData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/upload/single', formData);
    }
    throw err;
  }
};

export const uploadMultipleFilesApi = async (files, folder = 'documents') => {
  const formData = new FormData();
  Array.from(files || []).slice(0, 10).forEach((file) => {
    formData.append('files', file);
  });
  if (folder) formData.append('folder', folder);
  try {
    return await api.post('/v1/upload/multiple', formData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/upload/multiple', formData);
    }
    throw err;
  }
};

export const uploadPublicFileApi = async (file, folder = 'documents') => {
  const formData = new FormData();
  formData.append('file', file);
  if (folder) formData.append('folder', folder);
  try {
    return await api.post('/v1/upload/public', formData);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/upload/public', formData);
    }
    throw err;
  }
};

// Workflow Stages APIs
export const getWorkflowStagesApi = async (params = {}) => {
  try {
    return await api.get('/v1/workflow-stages', { params });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/workflow-stages', { params });
    }
    throw err;
  }
};

export const createWorkflowStageApi = async (data) => {
  try {
    return await api.post('/v1/workflow-stages', data);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/workflow-stages', data);
    }
    throw err;
  }
};

export const reorderWorkflowStagesApi = async (orderedIds = []) => {
  const payload = { orderedIds };
  try {
    return await api.patch('/v1/workflow-stages/reorder', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch('/workflow-stages/reorder', payload);
    }
    throw err;
  }
};

export const updateWorkflowStageApi = async (id, data) => {
  const enc = encodeURIComponent(id);
  try {
    return await api.patch(`/v1/workflow-stages/${enc}`, data);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch(`/workflow-stages/${enc}`, data);
    }
    throw err;
  }
};

export const deleteWorkflowStageApi = async (id) => {
  const enc = encodeURIComponent(id);
  try {
    return await api.delete(`/v1/workflow-stages/${enc}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.delete(`/workflow-stages/${enc}`);
    }
    throw err;
  }
};

// Purchase Order Workflow APIs
export const getWorkflowQueueApi = async (params = {}) => {
  try {
    return await api.get('/v1/purchase-orders/workflow/queue', { params });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/purchase-orders/workflow/queue', { params });
    }
    throw err;
  }
};

export const getOrderWorkflowApi = async (id) => {
  const enc = encodeURIComponent(id);
  try {
    return await api.get(`/v1/purchase-orders/${enc}/workflow`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get(`/purchase-orders/${enc}/workflow`);
    }
    throw err;
  }
};

export const assignOrderWorkflowApi = async (id, payload) => {
  const enc = encodeURIComponent(id);
  try {
    return await api.patch(`/v1/purchase-orders/${enc}/workflow/assign`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch(`/purchase-orders/${enc}/workflow/assign`, payload);
    }
    throw err;
  }
};

export const advanceOrderWorkflowApi = async (id, payload = {}) => {
  const enc = encodeURIComponent(id);
  try {
    return await api.post(`/v1/purchase-orders/${enc}/workflow/advance`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post(`/purchase-orders/${enc}/workflow/advance`, payload);
    }
    throw err;
  }
};

export const sendBackOrderWorkflowApi = async (id, payload) => {
  const enc = encodeURIComponent(id);
  try {
    return await api.post(`/v1/purchase-orders/${enc}/workflow/send-back`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post(`/purchase-orders/${enc}/workflow/send-back`, payload);
    }
    throw err;
  }
};

// Internal Chat APIs
export const getInternalChatContactsApi = async (params = {}) => {
  try {
    return await api.get('/v1/internal-chat/eligible-contacts', { params });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/internal-chat/eligible-contacts', { params });
    }
    throw err;
  }
};

export const getInternalChatConversationsApi = async (params = {}) => {
  try {
    return await api.get('/v1/internal-chat/conversations', { params });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/internal-chat/conversations', { params });
    }
    throw err;
  }
};

export const getInternalChatUnreadSummaryApi = async () => {
  try {
    return await api.get('/v1/internal-chat/unread-summary');
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/internal-chat/unread-summary');
    }
    throw err;
  }
};

export const getInternalChatMessagesByUserApi = async (targetUserId, params = {}) => {
  const enc = encodeURIComponent(targetUserId);
  try {
    return await api.get(`/v1/internal-chat/user/${enc}/messages`, { params });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get(`/internal-chat/user/${enc}/messages`, { params });
    }
    throw err;
  }
};

export const sendInternalChatMessageToUserApi = async (targetUserId, payload) => {
  const enc = encodeURIComponent(targetUserId);
  try {
    return await api.post(`/v1/internal-chat/user/${enc}/messages`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post(`/internal-chat/user/${enc}/messages`, payload);
    }
    throw err;
  }
};

export const getInternalChatMessagesByConversationApi = async (conversationId, params = {}) => {
  const enc = encodeURIComponent(conversationId);
  try {
    return await api.get(`/v1/internal-chat/${enc}/messages`, { params });
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get(`/internal-chat/${enc}/messages`, { params });
    }
    throw err;
  }
};

export const replyInternalChatConversationApi = async (conversationId, payload) => {
  const enc = encodeURIComponent(conversationId);
  try {
    return await api.post(`/v1/internal-chat/${enc}/messages`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post(`/internal-chat/${enc}/messages`, payload);
    }
    throw err;
  }
};

export const getInternalChatAccessRulesApi = async () => {
  try {
    return await api.get('/v1/internal-chat/access-rules');
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.get('/internal-chat/access-rules');
    }
    throw err;
  }
};

export const createInternalChatAccessRuleApi = async (payload) => {
  try {
    return await api.post('/v1/internal-chat/access-rules', payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.post('/internal-chat/access-rules', payload);
    }
    throw err;
  }
};

export const updateInternalChatAccessRuleApi = async (id, payload) => {
  const enc = encodeURIComponent(id);
  try {
    return await api.patch(`/v1/internal-chat/access-rules/${enc}`, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.patch(`/internal-chat/access-rules/${enc}`, payload);
    }
    throw err;
  }
};

export const deleteInternalChatAccessRuleApi = async (id) => {
  const enc = encodeURIComponent(id);
  try {
    return await api.delete(`/v1/internal-chat/access-rules/${enc}`);
  } catch (err) {
    if (err.response?.status === 404) {
      return await api.delete(`/internal-chat/access-rules/${enc}`);
    }
    throw err;
  }
};

export { api };