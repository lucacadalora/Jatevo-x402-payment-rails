# Jatevo x402 Payment Platform

Enterprise-grade payment infrastructure for API monetization. Transform any API into a revenue-generating service with micropayments, instant settlements, and the industry's lowest platform fee.

## Overview

Jatevo x402 Payment Platform is a production-ready payment gateway specifically designed for API monetization. Built on the x402 protocol standard, our platform enables seamless pay-per-use API transactions with cryptocurrency settlements on Base and Solana networks.

### Key Differentiators

- **2% Platform Fee** - Industry's lowest fee compared to Stripe (2.9% + 30¢) and Paddle (5-10%)
- **Instant Settlement** - Direct wallet-to-wallet transfers, no 7-14 day waiting periods
- **Zero Integration Complexity** - Drop-in replacement for existing APIs
- **Multi-Chain Support** - Accept payments on Base (Ethereum L2) and Solana
- **Enterprise Ready** - Production-grade infrastructure with 99.9% uptime SLA

## Architecture

```
┌─────────────┐     ┌──────────────┐     ┌─────────────┐     ┌──────────────┐
│   Client    │────►│   Jatevo     │────►│ Facilitator │────►│  Provider    │
│ Application │ 402 │   Gateway    │ x402│   Service   │ USDC│     API      │
└─────────────┘     └──────────────┘     └─────────────┘     └──────────────┘
                           │                      │
                           └──────────────────────┘
                            98% instant settlement
```

## Quick Start

### Installation

```bash
git clone https://github.com/jatevo/jatevo-x402-payment.git
cd jatevo-x402-payment
npm install
```

### Configuration

Create a `.env` file with your configuration:

```bash
# Required Configuration
DATABASE_URL=postgresql://user:pass@localhost/jatevo_x402
ADDRESS=0x... # Your platform wallet address for receiving fees
NETWORK=base # or base-sepolia for testnet

# Facilitator Configuration (optional - defaults to PayAI)
FACILITATOR_URL=https://facilitator.payai.network # Or your custom facilitator

# Optional Configuration
PORT=3001
BASE_URL=https://api.yourdomain.com
PLATFORM_FEE_PERCENT=2 # Customize platform fee (default: 2%)
```

### Database Setup

```bash
# Run database migrations
npm run db:push

# For production with existing data
npm run db:migrate
```

### Start the Platform

```bash
# Development
npm run dev

# Production
npm run build
npm start
```

## API Provider Integration

### 1. Register Your API Service

```javascript
const response = await fetch('https://api.jatevo.ai/marketplace/register', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    name: "Translation API",
    email: "contact@translation-api.com",
    walletAddress: "0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb0",
    walletNetwork: "base",
    apiEndpoint: "https://api.translation-service.com",
    serviceType: "compute",
    pricing: "0.001", // $0.001 per request
    description: "High-quality neural translation supporting 120+ languages",
    webhookUrl: "https://api.translation-service.com/webhooks/payment"
  })
});

const { client, apiKey } = await response.json();
console.log('API Key:', apiKey); // Save securely - shown only once
console.log('Marketplace Endpoint:', client.wrapperEndpoint);
```

### 2. Receive Forwarded Requests

Your API receives verified, paid requests with settlement tracking:

```javascript
// Your existing API endpoint
app.post('/translate', async (req, res) => {
  // Payment already verified by Jatevo
  const settlementId = req.headers['x-jatevo-settlement-id'];
  const payerAddress = req.headers['x-jatevo-payer-address'];
  const network = req.headers['x-jatevo-payment-network'];
  
  // Process the actual API request
  const translation = await translateText(req.body);
  
  // Return response - settlement happens automatically
  res.json({ 
    translation,
    settlementId // Optional: include for client tracking
  });
});
```

### 3. Monitor Your Earnings

```javascript
// Get your service statistics
const stats = await fetch('https://api.jatevo.ai/marketplace/clients/stats', {
  headers: { 
    'Authorization': `Bearer ${apiKey}`
  }
});

const data = await stats.json();
console.log('Total Requests:', data.totalRequests);
console.log('Revenue (USD):', data.totalRevenue);
console.log('Pending Settlements:', data.pendingSettlements);
```

## For API Consumers

### Using x402-enabled APIs

```javascript
import { withPaymentInterceptor } from 'x402-axios';
import axios from 'axios';
import { privateKeyToAccount } from 'viem/accounts';

// Configure payment account
const account = privateKeyToAccount('0x_YOUR_PRIVATE_KEY');
const client = withPaymentInterceptor(
  axios.create({ baseURL: 'https://api.jatevo.ai' }),
  account
);

// Make paid API calls - payment handled automatically
const response = await client.post('/marketplace/proxy/service_id/translate', {
  text: "Hello world",
  targetLanguage: "es"
});

console.log(response.data.translation); // "Hola mundo"
```

## Platform Features

### Payment Verification

- **Dual Network Support**: Seamlessly handle Base and Solana payments
- **On-Chain Verification**: Direct blockchain validation for maximum security
- **Facilitator Flexibility**: Use PayAI, Jatevo, or deploy your own facilitator
- **Automatic Retry Logic**: Built-in resilience for network interruptions

### Settlement System

- **Instant Settlements**: 98% of payment directly to provider wallets
- **Transparent Tracking**: Every transaction tracked with unique settlement IDs
- **Webhook Notifications**: Real-time updates on payment status
- **Batch Processing**: Efficient handling of high-volume transactions

### Security

- **API Key Authentication**: Secure key generation and validation
- **Rate Limiting**: Configurable limits per service and client
- **Request Validation**: Automatic input sanitization and verification
- **CORS Support**: Configurable cross-origin resource sharing

## Self-Hosting Guide

### Using Custom Facilitator

Deploy your own facilitator for complete control:

```bash
# Set your facilitator URL
FACILITATOR_URL=https://facilitator.yourdomain.com

# Configure network preferences
PRIMARY_FACILITATOR_URL=https://facilitator.yourdomain.com
FALLBACK_FACILITATOR_URL=https://facilitator.payai.network
```

### Docker Deployment

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --production
COPY . .
RUN npm run build
EXPOSE 3001
CMD ["npm", "start"]
```

```yaml
# docker-compose.yml
version: '3.8'
services:
  jatevo-x402:
    build: .
    environment:
      DATABASE_URL: ${DATABASE_URL}
      FACILITATOR_URL: ${FACILITATOR_URL}
      ADDRESS: ${ADDRESS}
      NETWORK: ${NETWORK}
    ports:
      - "3001:3001"
    depends_on:
      - postgres
  
  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_DB: jatevo_x402
      POSTGRES_USER: jatevo
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data

volumes:
  postgres_data:
```

## Database Schema

The platform uses PostgreSQL with the following core tables:

- `marketplace_clients` - Registered API services
- `marketplace_settlements` - Payment settlements and fees
- `marketplace_usage` - Request analytics and metrics
- `marketplace_webhooks` - Webhook delivery tracking

See [docs/database-schema.md](docs/database-schema.md) for complete schema documentation.

## API Reference

### Endpoints

#### Service Registration
`POST /api/marketplace/register` - Register new API service

#### Service Management  
`GET /api/marketplace/clients` - List all services  
`GET /api/marketplace/clients/:id` - Get service details  
`PUT /api/marketplace/clients/:id` - Update service configuration  
`DELETE /api/marketplace/clients/:id` - Remove service

#### Analytics
`GET /api/marketplace/stats` - Platform statistics  
`GET /api/marketplace/clients/:id/stats` - Service-specific analytics  
`GET /api/marketplace/settlements` - Settlement history

#### Proxy Gateway
`* /api/marketplace/proxy/:clientId/*` - x402 payment proxy endpoint

See [docs/api-reference.md](docs/api-reference.md) for complete API documentation.

## Migration Guides

### From Stripe Connect

```javascript
// Before (Stripe Connect)
const account = await stripe.accounts.create({
  type: 'standard'
});

// After (Jatevo x402)
const { client, apiKey } = await registerService({
  name: "Your API",
  walletAddress: "0x...",
  pricing: "0.10"
});
```

See [docs/migration-stripe.md](docs/migration-stripe.md) for complete migration guide.

### From Paddle

See [docs/migration-paddle.md](docs/migration-paddle.md) for Paddle migration guide.

## Examples

### LLM API Monetization
```javascript
// Complete example for monetizing an LLM API
// See examples/llm-api/
```

### Data API Service
```javascript
// Financial data API with tiered pricing
// See examples/data-api/
```

### Compute Service
```javascript
// Image processing API with pay-per-use
// See examples/compute-service/
```

## Production Deployment

### System Requirements

- Node.js 20+ 
- PostgreSQL 15+
- 2GB RAM minimum
- SSL certificate for HTTPS

### Environment Variables

```bash
# Production Configuration
NODE_ENV=production
DATABASE_URL=postgresql://user:pass@host/db?ssl=true
ADDRESS=0x... # Platform wallet for fee collection
NETWORK=base # Mainnet only for production
FACILITATOR_URL=https://facilitator.jatevo.ai # Coming soon
BASE_URL=https://api.yourdomain.com
PORT=3001

# Security
API_KEY_SECRET=random-32-char-string
SESSION_SECRET=random-32-char-string
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX_REQUESTS=100

# Monitoring
SENTRY_DSN=https://...@sentry.io/...
LOG_LEVEL=info
```

### Health Monitoring

The platform includes health check endpoints:

```bash
# Basic health check
GET /health

# Detailed status including database and facilitator
GET /health/detailed
```

## Contributing

We welcome contributions from the community. Please read our [Contributing Guide](CONTRIBUTING.md) for details on our code of conduct and the process for submitting pull requests.

### Development Setup

```bash
# Clone the repository
git clone https://github.com/jatevo/jatevo-x402-payment.git
cd jatevo-x402-payment

# Install dependencies
npm install

# Run tests
npm test

# Run linting
npm run lint

# Run in development mode
npm run dev
```

## Security

### Reporting Vulnerabilities

Please report security vulnerabilities to security@jatevo.ai. Do not open public issues for security concerns.

### Best Practices

1. Always use HTTPS in production
2. Rotate API keys regularly
3. Implement rate limiting for your APIs
4. Monitor settlement transactions
5. Keep facilitator URLs secure
6. Use environment variables for sensitive configuration

See [SECURITY.md](SECURITY.md) for complete security guidelines.

## Support

### Documentation
- [API Reference](docs/api-reference.md)
- [Integration Guide](docs/integration-guide.md)
- [Troubleshooting](docs/troubleshooting.md)
- [FAQ](docs/faq.md)

### Community
- GitHub Issues: [github.com/jatevo/jatevo-x402-payment/issues](https://github.com/jatevo/jatevo-x402-payment/issues)
- Discord: [discord.gg/jatevo](https://discord.gg/jatevo)
- Twitter: [@JatevoAI](https://twitter.com/JatevoAI)

### Enterprise Support
For enterprise support, SLA agreements, and custom deployments, contact enterprise@jatevo.ai

## License

This project is licensed under the MIT License - see [LICENSE](LICENSE) file for details.

## Roadmap

### Q1 2025
- Launch facilitator.jatevo.ai for production use
- WebSocket support for real-time payment notifications
- Multi-currency support (ETH, SOL native tokens)

### Q2 2025
- GraphQL API for advanced queries
- Automated tax reporting for providers
- SDK releases for Python, Go, Rust

### Q3 2025
- Decentralized facilitator network
- Cross-chain payment routing
- Enterprise dashboard with advanced analytics

## Acknowledgments

Built on the x402 protocol standard by PayAI Network. Special thanks to the open-source community for continuous feedback and contributions.

---

**Jatevo** - Enterprise Payment Rails for the API Economy

Transforming how APIs are monetized with instant settlements and the industry's lowest fees.