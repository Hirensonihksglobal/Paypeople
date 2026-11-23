import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { api } from '../lib/api.js';
import { setUser } from '../store/slices/authSlice.js';
import { useToast } from '../components/ui/ToastContext.jsx';
import { DEFAULT_THEME_COLOR, normalizeHex, applyThemeVariables, isValidHex } from '../utils/colorUtils.js';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const dispatch = useDispatch();
  const toast = useToast();
  const user = useSelector((state) => state.auth.user);

  // User's saved color from DB, fallback to purple default
  const savedColor = useMemo(() => {
    return normalizeHex(user?.theme_color || DEFAULT_THEME_COLOR);
  }, [user?.theme_color]);

  // Current color being previewed or actively selected
  const [currentColor, setCurrentColor] = useState(savedColor);
  const [isSaving, setIsSaving] = useState(false);

  // Sync with user's saved color whenever user auth state changes (login, logout, refresh)
  useEffect(() => {
    setCurrentColor(savedColor);
    applyThemeVariables(savedColor);
  }, [savedColor]);

  // Preview a color in real-time across the app without saving yet
  const previewColor = useCallback((hex) => {
    if (!hex) return;
    const clean = normalizeHex(hex);
    setCurrentColor(clean);
    applyThemeVariables(clean);
  }, []);

  // Save the color to database via authenticated session
  const saveTheme = useCallback(async (colorToSave) => {
    const targetHex = normalizeHex(colorToSave || currentColor);
    if (!isValidHex(targetHex)) {
      toast.show('Please provide a valid HEX color code', 'error');
      return false;
    }

    setIsSaving(true);
    try {
      const res = await api.patch('/auth/theme', { themeColor: targetHex });
      if (res.data?.success) {
        // Update user in Redux so theme persists in app state
        if (user) {
          dispatch(setUser({ ...user, theme_color: targetHex }));
        }
        applyThemeVariables(targetHex);
        setCurrentColor(targetHex);
        toast.show('Theme preference saved to your account!', 'success');
        return true;
      }
      return false;
    } catch (err) {
      const msg = err.response?.data?.message || err.response?.data?.error?.message || 'Failed to save theme color';
      toast.show(msg, 'error');
      return false;
    } finally {
      setIsSaving(false);
    }
  }, [currentColor, dispatch, toast, user]);

  // Discard preview and revert to database saved color
  const discardChanges = useCallback(() => {
    setCurrentColor(savedColor);
    applyThemeVariables(savedColor);
    toast.show('Theme preview discarded', 'info');
  }, [savedColor, toast]);

  // Reset to default purple
  const resetToDefault = useCallback(() => {
    setCurrentColor(DEFAULT_THEME_COLOR);
    applyThemeVariables(DEFAULT_THEME_COLOR);
  }, []);

  const isDirty = useMemo(() => {
    return currentColor.toLowerCase() !== savedColor.toLowerCase();
  }, [currentColor, savedColor]);

  const value = useMemo(
    () => ({
      savedColor,
      currentColor,
      isDirty,
      isSaving,
      previewColor,
      saveTheme,
      discardChanges,
      resetToDefault,
      defaultColor: DEFAULT_THEME_COLOR,
    }),
    [savedColor, currentColor, isDirty, isSaving, previewColor, saveTheme, discardChanges, resetToDefault]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
