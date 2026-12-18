import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { idParamSchema } from '../../utils/schemas.js';
import { createOrgSchema, updateUserRoleSchema } from './admin.schema.js';
import * as adminService from './admin.service.js';

const router = Router();
router.use(authenticate, authorize('admin'));

router.get('/stats', asyncHandler(async (_req, res) => {
  res.json(await adminService.getDashboardStats());
}));

router.get('/users', asyncHandler(async (_req, res) => {
  res.json(await adminService.listUsers());
}));

router.patch('/users/:id/role', validate(idParamSchema, 'params'), validate(updateUserRoleSchema), asyncHandler(async (req, res) => {
  res.json(await adminService.updateUserRole(req.params.id, req.body.role, req.user));
}));

router.get('/organizations', asyncHandler(async (_req, res) => {
  res.json(await adminService.listOrganizations());
}));

router.post('/organizations', validate(createOrgSchema), asyncHandler(async (req, res) => {
  res.status(201).json(await adminService.createOrganization(req.body.name));
}));

export default router;
