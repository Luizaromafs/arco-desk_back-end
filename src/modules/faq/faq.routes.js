import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { idParamSchema } from '../../utils/schemas.js';
import {
  approveArticleSchema,
  createArticleSchema,
  listArticlesQuerySchema,
  rateArticleSchema,
} from './faq.schema.js';
import * as faqService from './faq.service.js';

const router = Router();
router.use(authenticate);

router.get('/categories', asyncHandler(async (_req, res) => {
  res.json(await faqService.listCategories());
}));

router.get('/articles', validate(listArticlesQuerySchema, 'query'), asyncHandler(async (req, res) => {
  res.json(await faqService.listArticles(req.user, req.query.category_id ?? null));
}));

router.post('/articles', authorize('tecnico', 'admin'), validate(createArticleSchema), asyncHandler(async (req, res) => {
  res.status(201).json(await faqService.createArticle(req.body, req.user));
}));

router.patch('/articles/:id/approve', authorize('admin'), validate(idParamSchema, 'params'), validate(approveArticleSchema), asyncHandler(async (req, res) => {
  res.json(await faqService.approveArticle(req.params.id, req.body.status, req.user));
}));

router.post('/articles/:id/rate', validate(idParamSchema, 'params'), validate(rateArticleSchema), asyncHandler(async (req, res) => {
  res.json(await faqService.rateArticle(req.params.id, req.body.helpful, req.user));
}));

export default router;
