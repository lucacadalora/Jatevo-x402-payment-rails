/**
 * Demo Client API Example
 * This simulates a client API that will be wrapped by our payment platform
 */

const express = require('express');
const app = express();
const PORT = 4000;

app.use(express.json());

// Example endpoint: Text analysis service
app.post('/analyze', (req, res) => {
  console.log('📨 Received request from Jatevo wrapper:');
  console.log('  Settlement ID:', req.headers['x-jatevo-settlement-id']);
  console.log('  Payer:', req.headers['x-jatevo-payer-address']);
  console.log('  Network:', req.headers['x-jatevo-payment-network']);
  console.log('  Body:', req.body);
  
  // Simulate processing
  const { text } = req.body;
  
  if (!text) {
    return res.status(400).json({ error: 'Text is required' });
  }
  
  // Mock analysis result
  const result = {
    originalText: text,
    wordCount: text.split(' ').length,
    charCount: text.length,
    sentiment: Math.random() > 0.5 ? 'positive' : 'negative',
    confidence: (Math.random() * 0.4 + 0.6).toFixed(2), // 0.60 - 1.00
    keywords: text.split(' ').slice(0, 3),
    processedAt: new Date().toISOString(),
  };
  
  console.log('✅ Returning analysis result');
  res.json(result);
});

// Example endpoint: Data fetch service
app.get('/data/:dataId', (req, res) => {
  console.log('📨 Received data request from Jatevo wrapper:');
  console.log('  Data ID:', req.params.dataId);
  console.log('  Settlement ID:', req.headers['x-jatevo-settlement-id']);
  
  // Mock data response
  res.json({
    dataId: req.params.dataId,
    data: {
      name: `Dataset ${req.params.dataId}`,
      records: Math.floor(Math.random() * 10000),
      lastUpdated: new Date().toISOString(),
      format: 'JSON',
    },
    retrievedAt: new Date().toISOString(),
  });
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'healthy', service: 'demo-client-api' });
});

// Start server
app.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════════╗
║            Demo Client API                      ║
╚══════════════════════════════════════════════════╝

🎯 Server running on http://localhost:${PORT}

Available endpoints:
- POST /analyze         - Text analysis service
- GET  /data/:id       - Data retrieval service
- GET  /health         - Health check

This is a demo API that will be monetized through 
the Jatevo x402 Payment Platform.

To register this API:
1. Start the payment platform backend
2. Use the registration script to register this API
3. Users can then access it through the wrapper endpoint
  `);
});