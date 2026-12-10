import axios from "axios";

const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || "http://localhost:5000/api",
  timeout: 15000
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("career_hub_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (error.response?.status !== 401 || originalRequest?.url === "/auth/refresh" || originalRequest?._retry) {
      if (error.response?.status === 401 && !originalRequest?.url?.startsWith("/auth/login")) {
        localStorage.removeItem("career_hub_token");
        localStorage.removeItem("career_hub_refresh");
        localStorage.removeItem("career_hub_user");
      }
      return Promise.reject(error);
    }

    const refreshToken = localStorage.getItem("career_hub_refresh");
    if (!refreshToken) return Promise.reject(error);
    originalRequest._retry = true;
    try {
      const response = await axios.post(
        `${process.env.REACT_APP_API_URL || "http://localhost:5000/api"}/auth/refresh`,
        { refreshToken }
      );
      const payload = response.data.data;
      localStorage.setItem("career_hub_token", payload.accessToken);
      localStorage.setItem("career_hub_refresh", payload.refreshToken);
      originalRequest.headers.Authorization = `Bearer ${payload.accessToken}`;
      return api(originalRequest);
    } catch (_refreshError) {
      localStorage.removeItem("career_hub_token");
      localStorage.removeItem("career_hub_refresh");
      localStorage.removeItem("career_hub_user");
      return Promise.reject(error);
    }
  }
);

export default api;
