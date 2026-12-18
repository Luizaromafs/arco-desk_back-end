export const validate = (schema, source = 'body') => (req, _res, next) => {
  const input = source === 'body' && req.body === undefined ? {} : req[source];
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return next(parsed.error);
  }
  req[source] = parsed.data;
  return next();
};
