import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../src/app.js';
import { prisma } from '../src/shared/prisma.js';
import { MODULE_REGISTRY, validateModuleDependencies } from '../src/modules/organizations/modules.registry.js';

describe('Modular Architecture & Multi-Tenant Organization', () => {
  let agent;
  let testOrgId;

  beforeAll(async () => {
    // Ensure default organization exists
    let org = await prisma.organization.findFirst();
    if (!org) {
      org = await prisma.organization.create({
        data: {
          id: '00000000-0000-0000-0000-000000000001',
          name: 'Pay365 Global Corp',
          code: 'ORG-DEFAULT',
          slug: 'pay365-global',
        },
      });
    }

    // Ensure admin user exists with org link
    const hash = await bcrypt.hash('Password@123', 4);
    await prisma.user.upsert({
      where: { email: 'admin@pay365.dev' },
      update: { passwordHash: hash, organizationId: org.id },
      create: {
        email: 'admin@pay365.dev',
        passwordHash: hash,
        fullName: 'System Administrator',
        role: 'ADMIN',
        organizationId: org.id,
      },
    });

    agent = request.agent(app);
    const loginRes = await agent
      .post('/api/v1/auth/login')
      .send({ email: 'admin@pay365.dev', password: 'Password@123' });
    expect(loginRes.status).toBe(200);
    testOrgId = loginRes.body.data.user.organization_id || org.id;
  });

  it('provides a central module registry with dependencies and metadata', async () => {
    const res = await agent.get('/api/v1/organizations/registry');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);

    const moduleIds = res.body.data.map((m) => m.id);
    expect(moduleIds).toContain('dashboard');
    expect(moduleIds).toContain('employees');
    expect(moduleIds).toContain('attendance');
    expect(moduleIds).toContain('timeoff');
    expect(moduleIds).toContain('payroll');
    expect(moduleIds).toContain('reports');
  });

  it('validates module dependencies correctly', () => {
    // Attendance requires employees
    const missing = validateModuleDependencies(['attendance']);
    expect(missing.length).toBeGreaterThan(0);
    expect(missing[0].module).toBe('attendance');
    expect(missing[0].missingDependency).toBe('employees');

    // Both present -> valid
    const valid = validateModuleDependencies(['employees', 'attendance']);
    expect(valid.length).toBe(0);
  });

  it('fetches current organization with modules and settings', async () => {
    const res = await agent.get('/api/v1/organizations/current');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.id).toBe(testOrgId);
    expect(Array.isArray(res.body.data.modules)).toBe(true);
  });

  it('allows toggling module configuration and submodule settings', async () => {
    // Update attendance module settings
    const updateRes = await agent
      .put(`/api/v1/organizations/current/modules/attendance`)
      .send({
        isEnabled: true,
        settings: { overtime: false, wfh: true, manualAttendance: true },
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.success).toBe(true);
    expect(updateRes.body.data.settings.overtime).toBe(false);

    // Revert settings
    await agent
      .put(`/api/v1/organizations/current/modules/attendance`)
      .send({
        isEnabled: true,
        settings: { overtime: true, wfh: true, manualAttendance: true },
      });
  });

  it('manages organization custom employee fields', async () => {
    // 1. Create a custom field
    const createRes = await agent
      .post('/api/v1/organizations/current/custom-fields')
      .send({
        fieldName: 'emergency_blood_group',
        fieldLabel: 'Blood Group',
        fieldType: 'dropdown',
        isRequired: false,
        options: ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'],
        section: 'additional',
        displayOrder: 1,
      });
    expect(createRes.status).toBe(200);
    expect(createRes.body.success).toBe(true);
    const fieldId = createRes.body.data.id;
    expect(fieldId).toBeDefined();

    // 2. List custom fields
    const listRes = await agent.get('/api/v1/organizations/current/custom-fields');
    expect(listRes.status).toBe(200);
    const names = listRes.body.data.map((f) => f.fieldName);
    expect(names).toContain('emergency_blood_group');

    // 3. Clean up / deactivate
    const delRes = await agent.delete(`/api/v1/organizations/current/custom-fields/${fieldId}`);
    expect(delRes.status).toBe(200);
  });

  it('saves and retrieves organization settings (dashboard, preferences)', async () => {
    const prefs = {
      currency: 'INR',
      timezone: 'Asia/Kolkata',
      dateFormat: 'DD/MM/YYYY',
      timeFormat: '12h',
      weekStartDay: 1,
    };

    const saveRes = await agent
      .post('/api/v1/organizations/current/settings/preferences')
      .send(prefs);
    expect(saveRes.status).toBe(200);

    const getRes = await agent.get('/api/v1/organizations/current/settings/preferences');
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.dateFormat).toBe('DD/MM/YYYY');
  });
});
