import * as authService from './auth.service.js';

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const result = await authService.login(email, password);

    // Regenerate session to prevent session fixation attacks
    req.session.regenerate((err) => {
      if (err) return next(err);

      req.session.userId = result.user.id;
      req.session.role = result.user.role;
      req.session.employeeId = result.user.employee_id;
      req.session.organizationId = result.user.organization_id;

      req.session.save((saveErr) => {
        if (saveErr) return next(saveErr);
        return res.status(200).json({
          success: true,
          data: result,
        });
      });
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
      return res.status(200).json({
        success: true,
        data: null,
      });
    }
    const result = await authService.me(userId);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    if (err.status === 401 || err.code === 'SESSION_INVALID' || err.code === 'NOT_FOUND') {
      try {
        req.session?.destroy?.(() => {});
        res.clearCookie('sid');
      } catch {
        // Ignore session destroy error
      }
      return res.status(200).json({
        success: true,
        data: null,
      });
    }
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


