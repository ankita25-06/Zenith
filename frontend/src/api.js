import axios from "axios";
import { auth } from "./firebase";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  timeout: 120000,
});

api.interceptors.request.use(async (config) => {
  const user = auth.currentUser;
  if (user) {
    const token = await user.getIdToken();
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function apiError(e) {
  if (e.code === "ECONNABORTED") return "This is taking too long. Try a shorter video.";
  if (!e.response) return "Can't reach the Zenith API. Is the backend running?";
  const d = e.response.data?.detail;
  return typeof d === "string" ? d : `Something went wrong (${e.response.status}).`;
}

export default api;