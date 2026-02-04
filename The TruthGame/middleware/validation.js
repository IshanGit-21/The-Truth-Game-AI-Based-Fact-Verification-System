// middleware/validation.js - Input validation
const validateClaim = (req, res, next) => {
  const { claim } = req.body;
  
  if (!claim || typeof claim !== 'string') {
    return res.status(400).json({
      error: {
        message: 'Claim is required and must be a string',
        code: 'INVALID_CLAIM'
      }
    });
  }
  
  const trimmedClaim = claim.trim();
  
  // Validate length
  if (trimmedClaim.length < parseInt(process.env.MIN_CLAIM_LENGTH || 10)) {
    return res.status(400).json({
      error: {
        message: `Claim must be at least ${process.env.MIN_CLAIM_LENGTH || 10} characters`,
        code: 'CLAIM_TOO_SHORT'
      }
    });
  }
  
  if (trimmedClaim.length > parseInt(process.env.MAX_CLAIM_LENGTH || 1000)) {
    return res.status(400).json({
      error: {
        message: `Claim must not exceed ${process.env.MAX_CLAIM_LENGTH || 1000} characters`,
        code: 'CLAIM_TOO_LONG'
      }
    });
  }
  
  // Sanitize claim
  req.body.claim = trimmedClaim
    .replace(/<[^>]*>/g, '') // Remove HTML tags
    .substring(0, 1000); // Ensure max length
  
  next();
};

const validateAPIKey = (req, res, next) => {
  const apiKey = req.headers['x-api-key'];
  
  if (!apiKey || apiKey !== process.env.ADMIN_API_KEY) {
    return res.status(401).json({
      error: {
        message: 'Invalid or missing API key',
        code: 'UNAUTHORIZED'
      }
    });
  }
  
  next();
};

module.exports = {
  validateClaim,
  validateAPIKey
};