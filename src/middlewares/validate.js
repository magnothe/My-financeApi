/**
 * Valida body/query/params com Zod. No Express 5 `req.query` é somente leitura,
 * então os dados validados ficam em `req.valid.{body,query,params}`.
 */
function validate(schemas) {
  return (req, _res, next) => {
    req.valid = req.valid || {};
    for (const key of ['params', 'query', 'body']) {
      if (schemas[key]) req.valid[key] = schemas[key].parse(req[key] ?? {});
    }
    next();
  };
}

module.exports = validate;
