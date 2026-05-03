/**
 * Метаданные запроса для журнала аудита (IP, User-Agent).
 */
export function getAuditMeta(req) {
  const fwd = req.headers?.['x-forwarded-for'];
  const rawIp =
    typeof fwd === 'string'
      ? fwd.split(',')[0]?.trim()
      : Array.isArray(fwd)
        ? fwd[0]
        : null;
  const ipAddress = rawIp || req.ip || req.socket?.remoteAddress || null;
  const ua = req.headers?.['user-agent'];
  const userAgent = typeof ua === 'string' ? ua : null;
  return { ipAddress, userAgent };
}
