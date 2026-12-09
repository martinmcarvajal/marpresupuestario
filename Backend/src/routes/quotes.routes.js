const express = require('express');
const router = express.Router();

const {
  getAllQuotes,
  createQuote,
  getQuoteById,
  updateQuote,
  deleteQuote,
} = require('../controllers/quotes.controller');

router.get('/', getAllQuotes);
router.post('/', createQuote);
router.get('/:id', getQuoteById);
router.put('/:id', updateQuote);
router.delete('/:id', deleteQuote);

module.exports = router;