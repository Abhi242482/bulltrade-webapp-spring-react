import axios from "axios";
import * as types from "./ActionType";
import { persistor } from '../../state/Store';

const baseUrl = "http://localhost:5455";

// Helper: Check if JWT token is expired
const isTokenExpired = (token) => {
  if (!token) return true;
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64));
    const now = Math.floor(Date.now() / 1000);
    return payload.exp < now;
  } catch {
    return true;
  }
};

// Register
export const register = (userData) => async (dispatch) => {
  dispatch({ type: types.REGISTER_REQUEST });
  try {
    const response = await axios.post(`${baseUrl}/auth/signup`, userData);
    const user = response.data;

    localStorage.setItem("jwt", user.jwt);
    axios.defaults.headers.common["Authorization"] = `Bearer ${user.jwt}`;
    dispatch({ type: types.REGISTER_SUCCESS, payload: { jwt: user.jwt, user: user.user }  });

    // Fetch profile
    try {
      const userResponse = await axios.get(`${baseUrl}/api/users/profile`);
      dispatch({ type: types.GET_USER_SUCCESS, payload: userResponse.data });
    } catch (profileError) {
      dispatch({
        type: types.GET_USER_FAILURE,
        payload: profileError.response?.data?.message || profileError.message,
      });
    }
  } catch (error) {
    dispatch({
      type: types.REGISTER_FAILURE,
      payload: error.response?.data?.message || error.message,
    });
  }
};

// Login
export const login = ({ email, password }, navigate) => async (dispatch) => {
  dispatch({ type: types.LOGIN_REQUEST });
  try {
    const response = await axios.post(`${baseUrl}/auth/signin`, { email, password });
    const user = response.data;

    localStorage.setItem("jwt", user.jwt);
    axios.defaults.headers.common["Authorization"] = `Bearer ${user.jwt}`;
    dispatch({ type: types.LOGIN_SUCCESS, payload: { jwt: user.jwt, user: user.user }  });

    // Fetch user profile
    try {
      const userResponse = await axios.get(`${baseUrl}/api/users/profile`);
      dispatch({ type: types.GET_USER_SUCCESS, payload: userResponse.data });
      console.log("Login data:", userResponse);
    } catch (profileError) {
      dispatch({
        type: types.GET_USER_FAILURE,
        payload: profileError.response?.data?.message || profileError.message,
      });
    }

    navigate("/");
  } catch (error) {
    dispatch({
      type: types.LOGIN_FAILURE,
      payload: error.response?.data?.message || error.message,
    });
  }
};

// Get user profile
export const getUser = () => async (dispatch) => {
  const jwt = localStorage.getItem("jwt");
  if (!jwt) return;

  // Check if token is expired
  if (isTokenExpired(jwt)) {
    localStorage.removeItem("jwt");
    delete axios.defaults.headers.common["Authorization"];
    dispatch({
      type: types.GET_USER_FAILURE,
      payload: "Session expired. Please login again.",
    });
    return;
  }

  dispatch({ type: types.GET_USER_REQUEST });

  try {
    axios.defaults.headers.common["Authorization"] = `Bearer ${jwt}`;
    const response = await axios.get(`${baseUrl}/api/users/profile`);
    dispatch({ type: types.GET_USER_SUCCESS, payload: response.data });
  } catch (error) {
    const errorMsg = error.response?.data?.message || error.message;

    // Token expired server-side
    if (errorMsg === "Token expired" || error.response?.status === 401) {
      localStorage.removeItem("jwt");
      delete axios.defaults.headers.common["Authorization"];
      dispatch({
        type: types.GET_USER_FAILURE,
        payload: "Session expired. Please login again.",
      });
    } else {
      dispatch({
        type: types.GET_USER_FAILURE,
        payload: errorMsg,
      });
    }
  }
};

export const updateProfile = (formData) => async (dispatch) => {
  dispatch({ type: types.UPDATE_PROFILE_REQUEST });
  try {
    const jwt = localStorage.getItem("jwt");
    if (!jwt) throw new Error("No token found");

    axios.defaults.headers.common["Authorization"] = `Bearer ${jwt}`;
    const response = await axios.patch(`${baseUrl}/api/users/profile`, formData);
    
    dispatch({ type: types.UPDATE_PROFILE_SUCCESS, payload: response.data });

    // Optional: update user in state directly
    dispatch({ type: types.GET_USER_SUCCESS, payload: response.data });

  } catch (error) {
    dispatch({
      type: types.UPDATE_PROFILE_FAILURE,
      payload: error.response?.data?.message || error.message,
    });
  }
};

// Logout
export const logout = () => (dispatch) => {
  localStorage.removeItem("jwt");
  persistor.purge(); // Clear redux-persist storage
  dispatch({ type: "LOGOUT" });
};

// Send reset password link to email
export const sendResetPasswordLink = (email) => async (dispatch) => {
  dispatch({ type: types.SEND_RESET_PASSWORD_REQUEST });
  try {
    const res = await axios.post(`${baseUrl}/auth/forgot-password`, { email });
    dispatch({ type: types.SEND_RESET_PASSWORD_SUCCESS, payload: res.data.message });
  } catch (error) {
    dispatch({
      type: types.SEND_RESET_PASSWORD_FAILURE,
      payload: error.response?.data?.message || error.message,
    });
  }
};

// Reset password using token from email
export const resetPassword = ({ token, newPassword }) => async (dispatch) => {
  dispatch({ type: types.VERIFY_RESET_PASSWORD_REQUEST });
  try {
    const res = await axios.post(`${baseUrl}/auth/reset-password`, {
      token,
      newPassword,
    });
    dispatch({ type: types.VERIFY_RESET_PASSWORD_SUCCESS, payload: res.data.message });
  } catch (error) {
    dispatch({
      type: types.VERIFY_RESET_PASSWORD_FAILURE,
      payload: error.response?.data?.message || error.message,
    });
  }
};

export const toggleTwoFactor = () => async (dispatch, getState) => {
  try {
    dispatch({ type: types.TOGGLE_2FA_REQUEST });

    const token = getState().auth.jwt;
    const response = await axios.post(
      "http://localhost:5455/api/2fa/verify",
      {},
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    dispatch({
      type: types.TOGGLE_2FA_SUCCESS,
      payload: response.data,
    });

    // Optional: refetch user data
    dispatch({ type: "GET_USER_REQUEST" });
  } catch (error) {
    dispatch({
      type: types.TOGGLE_2FA_FAILURE,
      payload:
        error.response?.data?.message || error.message || "2FA toggle failed",
    });
  }
};