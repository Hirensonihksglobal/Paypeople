import * as celebrationsService from './celebrations.service.js';

export async function getUpcoming(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const { days, category, reference_date } = req.query;
    const data = await celebrationsService.getUpcomingEvents(orgId, {
      days,
      category,
      referenceDate: reference_date,
      user: req.user,
    });
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getSettings(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const data = await celebrationsService.getCelebrationSettings(orgId);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateSetting(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const { eventTypeCode } = req.params;
    const data = await celebrationsService.updateCelebrationSetting(orgId, eventTypeCode, req.body);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getTypes(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const data = await celebrationsService.getEventTypes(orgId);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function createType(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const data = await celebrationsService.createEventType(orgId, req.body);
    return res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateType(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const { id } = req.params;
    const data = await celebrationsService.updateEventType(orgId, id, req.body);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function deleteType(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const { id } = req.params;
    await celebrationsService.deleteEventType(orgId, id);
    return res.status(200).json({ success: true, message: 'Event type deleted' });
  } catch (err) {
    next(err);
  }
}

export async function listEvents(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const { employee_id, search } = req.query;
    const data = await celebrationsService.listEmployeeEvents(orgId, {
      employeeId: employee_id,
      search,
    });
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function createEvent(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const data = await celebrationsService.createEmployeeEvent(orgId, req.body);
    return res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateEvent(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const { id } = req.params;
    const data = await celebrationsService.updateEmployeeEvent(orgId, id, req.body);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function deleteEvent(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const { id } = req.params;
    await celebrationsService.deleteEmployeeEvent(orgId, id);
    return res.status(200).json({ success: true, message: 'Event deleted' });
  } catch (err) {
    next(err);
  }
}

export async function runEngine(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const { target_date } = req.body;
    const data = await celebrationsService.runCelebrationEngine(orgId, target_date);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}
