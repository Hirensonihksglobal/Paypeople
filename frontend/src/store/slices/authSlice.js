import { createSlice } from '@reduxjs/toolkit';

const AUTH_SNAPSHOT_KEY = 'paypeople_auth_snapshot';

export function readAuthSnapshot() {
  try {
    const raw = sessionStorage.getItem(AUTH_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.user ? parsed : null;
  } catch {
    return null;
  }
}

function writeAuthSnapshot(payload) {
  try {
    sessionStorage.setItem(
      AUTH_SNAPSHOT_KEY,
      JSON.stringify({
        user: payload.user,
        employee: payload.employee || null,
        organization: payload.organization || null,
        organizations: payload.organizations || [],
      })
    );
  } catch {
    // Ignore
  }
}

function clearAuthSnapshot() {
  try {
    sessionStorage.removeItem(AUTH_SNAPSHOT_KEY);
  } catch {
    // Ignore
  }
}

const initialState = {
  user: null,
  employee: null,
  organization: null,
  organizations: [],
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
      if (Array.isArray(action.payload.organizations)) {
        state.organizations = action.payload.organizations;
      }
      state.status = 'authenticated';
      writeAuthSnapshot(state);
    },
    setUser(state, action) {
      state.user = action.payload;
      state.status = 'authenticated';
      writeAuthSnapshot(state);
    },
    setOrganization(state, action) {
      state.organization = action.payload;
      if (action.payload?.id && Array.isArray(state.organizations)) {
        state.organizations = state.organizations.map((org) =>
          org.id === action.payload.id
            ? {
                ...org,
                name: action.payload.name || org.name,
                code: action.payload.code || org.code,
                logo_url: action.payload.logoUrl || action.payload.logo_url || org.logo_url || null,
              }
            : org
        );
      }
      if (state.user) writeAuthSnapshot(state);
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
      state.organizations = [];
      state.status = 'idle';
      clearAuthSnapshot();
    },
  },
});

export const { setCredentials, setUser, setOrganization, updateHrmsSettings, updateOrganizationModule, bootstrapDone, logoutSuccess } = authSlice.actions;
export default authSlice.reducer;
