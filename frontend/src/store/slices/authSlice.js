import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  user: null,
  employee: null,
  organization: null,
  status: 'bootstrapping', // 'bootstrapping' | 'idle' | 'authenticated'
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials(state, action) {
      state.user = action.payload.user;
      state.employee = action.payload.employee || null;
      state.organization = action.payload.organization || null;
      state.status = 'authenticated';
    },
    setUser(state, action) {
      state.user = action.payload;
      state.status = 'authenticated';
    },
    setOrganization(state, action) {
      state.organization = action.payload;
    },
    updateHrmsSettings(state, action) {
      if (!state.organization) return;
      const settings = Array.isArray(state.organization.settings) ? [...state.organization.settings] : [];
      const idx = settings.findIndex((s) => s.category === 'hrms');
      if (idx !== -1) {
        settings[idx] = { ...settings[idx], config: action.payload };
      } else {
        settings.push({ category: 'hrms', config: action.payload });
      }
      state.organization = { ...state.organization, settings };
    },
    updateOrganizationModule(state, action) {
      const { moduleId, isEnabled, settings } = action.payload;
      if (state.organization && state.organization.modules) {
        const idx = state.organization.modules.findIndex((m) => m.moduleId === moduleId);
        if (idx !== -1) {
          state.organization.modules[idx].isEnabled = isEnabled;
          if (settings) state.organization.modules[idx].settings = settings;
        } else {
          state.organization.modules.push({ moduleId, isEnabled, isAvailable: true, settings: settings || {} });
        }
      }
    },
    bootstrapDone(state) {
      if (state.status === 'bootstrapping') {
        state.status = 'idle';
      }
    },
    logoutSuccess(state) {
      state.user = null;
      state.employee = null;
      state.organization = null;
      state.status = 'idle';
    },
  },
});

export const { setCredentials, setUser, setOrganization, updateHrmsSettings, updateOrganizationModule, bootstrapDone, logoutSuccess } = authSlice.actions;
export default authSlice.reducer;
