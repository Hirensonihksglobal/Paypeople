import * as authService from './auth.service.js';

function saveSessionAuth(req, result, res, next, statusCode = 200) {
  req.session.userId = result.user.id;
  req.session.role = result.user.role;
  req.session.employeeId = result.user.employee_id;
  req.session.organizationId = result.user.organization_id;

  req.session.save((saveErr) => {
    if (saveErr) return next(saveErr);
    return res.status(statusCode).json({
      success: true,
      data: result,
    });
  });
}

export async function forgotPassword(req, res, next) {
  try {
    const result = await authService.requestPasswordReset(req.body.email);
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req, res, next) {
  try {
    const { email, code, newPassword } = req.body;
    const result = await authService.resetPasswordWithCode(email, code, newPassword);
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function registerOrganization(req, res, next) {
  try {
    const result = await authService.registerOrganization(req.body);
    req.session.regenerate((err) => {
      if (err) return next(err);
      saveSessionAuth(req, result, res, next, 201);
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const result = await authService.login(email, password);
    req.session.regenerate((err) => {
      if (err) return next(err);
      saveSessionAuth(req, result, res, next, 200);
    });
  } catch (err) {
    next(err);
  }
}

export function logout(req, res, next) {
  if (req.session) {
    req.session.destroy((err) => {
      if (err) return next(err);
      res.clearCookie('sid');
      return res.status(200).json({ success: true, data: null });
    });
  } else {
    res.clearCookie('sid');
    return res.status(200).json({ success: true, data: null });
  }
}

export async function me(req, res, next) {
  try {
    const userId = req.user?.id || req.session?.userId;
    if (!userId) {
      return res.status(200).json({ success: true, data: null });
    }
    const result = await authService.me(userId, req.session?.organizationId || null);
    if (result?.user) {
      req.session.organizationId = result.user.organization_id;
      req.session.role = result.user.role;
      req.session.employeeId = result.user.employee_id;
    }
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    if (err.status === 401 || err.code === 'SESSION_INVALID' || err.code === 'NOT_FOUND') {
      try {
        req.session?.destroy?.(() => {});
        res.clearCookie('sid');
      } catch {
        // Ignore session destroy error
      }
      return res.status(200).json({ success: true, data: null });
    }
    next(err);
  }
}

export async function switchOrganization(req, res, next) {
  try {
    const result = await authService.switchOrganization(req.user.id, req.body.organizationId);
    saveSessionAuth(req, result, res, next, 200);
  } catch (err) {
    next(err);
  }
}

export async function previewInvitation(req, res, next) {
  try {
    const data = await authService.getInvitationPreview(req.params.token);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function acceptInvitation(req, res, next) {
  try {
    const result = await authService.acceptInvitation(req.body);
    req.session.regenerate((err) => {
      if (err) return next(err);
      saveSessionAuth(req, result, res, next, 200);
    });
  } catch (err) {
    next(err);
  }
}

export async function changePassword(req, res, next) {
  try {
    const userId = req.user?.id || req.session?.userId;
    const { currentPassword, newPassword } = req.body;
    const result = await authService.changePassword(userId, currentPassword, newPassword);
    return res.status(200).json({
      success: true,
      data: result,
      message: 'Password changed successfully',
    });
  } catch (err) {
    next(err);
  }
}

export async function updateProfile(req, res, next) {
  try {
    const userId = req.user?.id || req.session?.userId;
    const { fullName } = req.body;
    const result = await authService.updateProfile(userId, { fullName });
    return res.status(200).json({
      success: true,
      data: result,
      message: 'Profile updated successfully',
    });
  } catch (err) {
    next(err);
  }
}

export async function updateTheme(req, res, next) {
  try {
    const userId = req.user?.id || req.session?.userId;
    const { themeColor } = req.body;
    const result = await authService.updateTheme(userId, themeColor);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}
